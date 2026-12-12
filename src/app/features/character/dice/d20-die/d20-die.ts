import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  OnDestroy,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
  input,
} from '@angular/core';
import {
  brightness,
  D20_FACES,
  FACE_EDGE,
  faceToFront,
  labelFaces,
  Quat,
  quatFromAxis,
  quatMultiply,
  quatSlerp,
  quatToMatrix,
  randomAxis,
  rotateVector,
  Vec3,
} from '../d20-geometry';

export interface DieRoll {
  id: string;
  sides: number;
  value: number;
}

type Phase = 'idle' | 'spin' | 'settle';

// Das Würfeln dauert mindestens so lange, auch wenn das Ergebnis früher da ist
const MIN_SPIN_MS = 600;
const SETTLE_MS = 1250;
// Höhen als Anteil der Würfelbreite
const LIFT = 0.4;
const HOP = 0.41;

@Component({
  selector: 'app-d20-die',
  templateUrl: './d20-die.html',
  styleUrl: './d20-die.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--edge]': 'edge' },
})
export class D20Die implements OnDestroy {
  /** Beschriftung des Würfels, solange er ruht. */
  readonly sides = input(20);
  /** Letzter bekannter Wurf; ein neuer Wert löst die Landung aus. */
  readonly roll = input<DieRoll | null>(null);
  /** Der Würfel dreht sich, bis das Ergebnis da ist. */
  readonly spinning = input(false);
  /** Das Ergebnis liegt oben; liefert die Kennung des Wurfs. */
  readonly landed = output<string>();

  protected readonly faces = D20_FACES;
  protected readonly edge = FACE_EDGE;
  protected readonly labels = signal<number[]>(labelFaces(20));
  protected readonly phase = signal<Phase>('idle');
  protected readonly winIndex = signal<number | null>(null);
  protected readonly justLanded = signal(false);
  protected readonly bursts = signal<{ x: number; y: number }[]>([]);
  protected readonly motes = Array.from({ length: 12 }, () => ({
    x: 15 + Math.random() * 70,
    duration: 5 + Math.random() * 5,
    delay: -Math.random() * 8,
    drift: (Math.random() - 0.5) * 40,
  }));

  private readonly die = viewChild.required<ElementRef<HTMLElement>>('die');
  private readonly scene = viewChild.required<ElementRef<HTMLElement>>('scene');
  private readonly shadow = viewChild.required<ElementRef<HTMLElement>>('shadow');
  private readonly shades = viewChildren<ElementRef<HTMLElement>>('shade');

  private labeledSides = 20;
  private lastId: string | undefined;
  private pose: Quat = faceToFront(D20_FACES[0]);
  private lift = 0;
  private ready = false;
  private frame = 0;
  private burstTimer: ReturnType<typeof setTimeout> | undefined;
  private pending: { roll: DieRoll; target: number } | null = null;
  private spin = { start: 0, from: this.pose, a1: [0, 1, 0] as Vec3, a2: [1, 0, 0] as Vec3, w1: 11, w2: 7 };
  private settle = { start: 0, from: this.pose, lift: 0, axis: [0, 1, 0] as Vec3, target: 0 };

  constructor() {
    this.showFace(this.labels().indexOf(20));
    afterNextRender(() => {
      this.ready = true;
      this.render(this.pose, this.lift);
    });
    effect(() => {
      const sides = this.sides();
      untracked(() => this.relabelIfIdle(sides));
    });
    effect(() => {
      const roll = this.roll();
      const spinning = this.spinning();
      untracked(() => this.sync(roll, spinning));
    });
  }

  private get reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private relabel(sides: number): void {
    this.labeledSides = sides;
    this.labels.set(labelFaces(sides));
  }

  private relabelIfIdle(sides: number): void {
    if (sides === this.labeledSides || this.phase() !== 'idle') return;
    this.relabel(sides);
    this.winIndex.set(null);
  }

  private faceFor(roll: DieRoll): number {
    if (roll.sides !== this.labeledSides) this.relabel(roll.sides);
    const candidates = this.labels()
      .map((label, index) => (label === roll.value ? index : -1))
      .filter((index) => index >= 0);
    return candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
  }

  private showFace(index: number): void {
    this.pose = faceToFront(D20_FACES[index]);
    this.lift = 0;
  }

  private sync(roll: DieRoll | null, spinning: boolean): void {
    // Ohne Wurf (z. B. beim Gruppenwechsel) beginnt der nächste Wurf wieder als Ausgangszustand
    if (!roll) this.lastId = undefined;
    if (roll && roll.id !== this.lastId) {
      const first = this.lastId === undefined && !spinning && this.phase() === 'idle';
      this.lastId = roll.id;
      if (first) this.snapTo(roll);
      else this.land(roll);
    }
    if (spinning && this.phase() !== 'spin') this.startSpin();
    else if (!spinning && this.phase() === 'spin' && !this.pending) this.stopSpin();
  }

  private snapTo(roll: DieRoll): void {
    const target = this.faceFor(roll);
    this.showFace(target);
    this.finish(roll, target);
  }

  private land(roll: DieRoll): void {
    const target = this.faceFor(roll);
    if (this.reducedMotion) {
      this.showFace(target);
      this.finish(roll, target);
      return;
    }
    if (this.phase() !== 'spin') this.startSpin();
    this.pending = { roll, target };
  }

  private startSpin(): void {
    if (this.reducedMotion) return;
    this.pending = null;
    this.phase.set('spin');
    this.winIndex.set(null);
    this.justLanded.set(false);
    this.spin = { start: performance.now(), from: this.pose, a1: randomAxis(), a2: randomAxis(), w1: 11, w2: 7 };
    this.run();
  }

  private stopSpin(): void {
    this.phase.set('idle');
    this.lift = 0;
    this.render(this.pose, 0);
  }

  private run(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0;
      this.tick(now);
    });
  }

  private tick(now: number): void {
    const phase = this.phase();
    if (phase === 'spin') {
      const t = (now - this.spin.start) / 1000;
      const rise = Math.min(1, Math.max(0, t) / 0.18);
      this.pose = quatMultiply(
        quatMultiply(quatFromAxis(this.spin.a1, this.spin.w1 * t), quatFromAxis(this.spin.a2, this.spin.w2 * t)),
        this.spin.from,
      );
      this.lift = -LIFT * rise * (0.6 + 0.4 * Math.sin(t * 7));
      this.render(this.pose, this.lift);
      if (this.pending && now - this.spin.start >= MIN_SPIN_MS) {
        this.settle = { start: now, from: this.pose, lift: this.lift, axis: randomAxis(), target: this.pending.target };
        this.phase.set('settle');
      }
    } else if (phase === 'settle') {
      const s = Math.min(1, (now - this.settle.start) / SETTLE_MS);
      const eased = 1 - Math.pow(1 - s, 3);
      const goal = faceToFront(D20_FACES[this.settle.target]);
      this.pose = quatMultiply(
        quatFromAxis(this.settle.axis, Math.PI * 2 * (1 - eased)),
        quatSlerp(this.settle.from, goal, eased),
      );
      const hop = -Math.abs(Math.cos(Math.PI * 1.5 * s)) * 0.75 * (1 - s) * HOP;
      this.lift = s === 1 ? 0 : Math.min(hop, this.settle.lift * (1 - eased));
      this.render(this.pose, this.lift);
      if (s === 1 && this.pending) {
        this.pose = goal;
        const { roll, target } = this.pending;
        this.pending = null;
        this.render(goal, 0);
        this.finish(roll, target);
      }
    }
    if (this.phase() !== 'idle') this.run();
  }

  private finish(roll: DieRoll, target: number): void {
    this.phase.set('idle');
    this.pending = null;
    this.winIndex.set(target);
    this.justLanded.set(true);
    this.burst();
    this.render(this.pose, this.lift);
    this.landed.emit(roll.id);
  }

  private burst(): void {
    clearTimeout(this.burstTimer);
    this.bursts.set(
      Array.from({ length: 16 }, () => {
        const angle = Math.random() * Math.PI * 2;
        const radius = 50 + Math.random() * 90;
        return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * 0.7 - 20 };
      }),
    );
    this.burstTimer = setTimeout(() => this.bursts.set([]), 1000);
  }

  private render(pose: Quat, lift: number): void {
    if (!this.ready) return;
    const m = quatToMatrix(pose);
    this.die().nativeElement.style.transform =
      `matrix3d(${m[0][0]},${m[1][0]},${m[2][0]},0,${m[0][1]},${m[1][1]},${m[2][1]},0,${m[0][2]},${m[1][2]},${m[2][2]},0,0,0,0,1)`;
    this.scene().nativeElement.style.transform = `translateY(${lift * 100}%)`;
    const height = Math.max(0, 1 - Math.abs(lift) / 0.8);
    const shadow = this.shadow().nativeElement.style;
    shadow.transform = `scale(${0.55 + 0.45 * height})`;
    shadow.opacity = String(0.35 + 0.65 * height);
    this.shades().forEach((shade, index) => {
      const normal = rotateVector(pose, D20_FACES[index].normal);
      shade.nativeElement.style.opacity = String(
        Math.max(0, Math.min(0.7, 1 - (0.45 + 0.85 * brightness(normal)))),
      );
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.burstTimer);
  }
}
