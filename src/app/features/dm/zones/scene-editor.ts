import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  OnDestroy,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { CoDmAccessError, CoDmService } from '../../../core/campaign/co-dm.service';
import { SceneEditorData, SceneZone, SceneZonesService, WorldFlag } from '../../../core/scene/scene-zones.service';
import { TokenMap } from '../../../core/world/map-tokens.service';
import { mapImages } from '../../world-display/token-map/token-map';

type Handle = 'move' | 'resize';

interface Drag {
  kind: 'create' | Handle;
  pointerId: number;
  startX: number;
  startY: number;
  origin: { x: number; y: number; w: number; h: number };
}

const MAP_LIST: readonly { id: TokenMap; label: string }[] = [
  { id: 'tavern', label: 'Taverne' },
  { id: 'forest_edge', label: 'Waldrand' },
  { id: 'forest_encounter', label: 'Düsterwald' },
  { id: 'forest_fork', label: 'Weggabelung' },
  { id: 'owl_bridge', label: 'Steinbrücke' },
  { id: 'hut', label: 'Baba Jagas Hütte' },
  { id: 'glow_mushrooms', label: 'Glühpilzlichtung' },
];
const MIN_SIZE = 2;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Zonen auf einer Szenenkarte ziehen: unsichtbar für Spieler, nur hier sichtbar. */
@Component({
  selector: 'app-scene-editor',
  templateUrl: './scene-editor.html',
  styleUrl: './scene-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'exitMapFullscreen()',
    '(document:fullscreenchange)': 'syncNativeFullscreen()',
  },
})
export class SceneEditor implements OnDestroy {
  readonly roomCode = input.required<string>();

  protected readonly maps = MAP_LIST;
  protected readonly map = signal<TokenMap>('tavern');
  protected readonly data = signal<SceneEditorData | null>(null);
  protected readonly draft = signal<SceneZone | null>(null);
  protected readonly busy = signal(false);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly aiKey = signal('');
  protected readonly aiIdea = signal('');
  protected readonly generating = signal(false);
  protected readonly aiError = signal('');
  /** Die Karte füllt den ganzen Bildschirm, um Zonen genau zu ziehen. */
  protected readonly mapFullscreen = signal(false);
  /** Im Vollbild: Wischen verschiebt die Karte, statt Zonen zu zeichnen. */
  protected readonly panMode = signal(false);
  protected readonly zoom = signal(MIN_ZOOM);
  protected readonly panning = computed(() => this.mapFullscreen() && this.panMode());
  protected readonly image = computed(() => mapImages[this.map()]);
  protected readonly flags = computed<WorldFlag[]>(() => this.data()?.flags ?? []);
  protected readonly zones = computed(() => {
    const draft = this.draft();
    const saved = (this.data()?.zones ?? []).map((zone) =>
      draft && draft.id === zone.id ? draft : zone,
    );
    return draft && draft.id === null ? [...saved, draft] : saved;
  });
  private readonly surface = viewChild<ElementRef<HTMLElement>>('surface');
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private readonly injector = inject(Injector);
  private readonly service = inject(SceneZonesService);
  private readonly coDm = inject(CoDmService);
  private version = 0;
  private drag?: Drag;
  private noticeTimer?: ReturnType<typeof setTimeout>;
  private nativeFullscreen = false;

  constructor() {
    effect(() => {
      const code = this.roomCode();
      const map = this.map();
      const version = ++this.version;
      untracked(() => void this.load(code, map, version, null));
    });
  }

  private async load(
    code: string,
    map: TokenMap,
    version: number,
    select: string | null,
  ): Promise<void> {
    this.error.set('');
    try {
      const data = await this.service.load(code, map);
      if (version !== this.version) return;
      this.data.set(data);
      const keep = select ?? this.draft()?.id ?? null;
      const found = keep ? data.zones.find((zone) => zone.id === keep) : undefined;
      this.draft.set(found ? { ...found } : this.draft()?.id === null ? this.draft() : null);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Szenenzonen konnten nicht geladen werden:', error);
      this.error.set('Die Zonen konnten nicht geladen werden. Bitte lade die Seite erneut.');
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }

  protected selectMap(value: string): void {
    const next = MAP_LIST.find((item) => item.id === value);
    if (!next || next.id === this.map() || this.generating()) return;
    this.aiError.set('');
    this.draft.set(null);
    this.data.set(null);
    this.loading.set(true);
    this.map.set(next.id);
  }

  protected select(zone: SceneZone): void {
    this.draft.set({ ...zone });
  }

  private point(event: PointerEvent): { x: number; y: number } | null {
    const rect = this.surface()?.nativeElement.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100),
      y: clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100),
    };
  }

  protected startCreate(event: PointerEvent): void {
    if (this.busy() || this.panning() || !event.isPrimary || event.button !== 0) return;
    const point = this.point(event);
    if (!point) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const x = round(point.x);
    const y = round(point.y);
    this.drag = {
      kind: 'create',
      pointerId: event.pointerId,
      startX: x,
      startY: y,
      origin: { x, y, w: 1, h: 1 },
    };
    this.draft.set(this.blank(x, y));
  }

  protected startEdit(event: PointerEvent, zone: SceneZone, kind: Handle): void {
    if (this.busy() || this.panning() || !event.isPrimary || event.button !== 0) return;
    const point = this.point(event);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const current = this.draft()?.id === zone.id && this.draft() ? this.draft()! : { ...zone };
    this.draft.set(current);
    this.drag = {
      kind,
      pointerId: event.pointerId,
      startX: point.x,
      startY: point.y,
      origin: { x: current.x, y: current.y, w: current.w, h: current.h },
    };
  }

  protected dragTo(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = this.point(event);
    if (!point) return;
    if (drag.kind === 'create') {
      const x = Math.min(drag.startX, point.x);
      const y = Math.min(drag.startY, point.y);
      this.patch({
        x: round(x),
        y: round(y),
        w: round(Math.max(1, Math.abs(point.x - drag.startX))),
        h: round(Math.max(1, Math.abs(point.y - drag.startY))),
      });
    } else if (drag.kind === 'move') {
      const { origin } = drag;
      this.patch({
        x: round(clamp(origin.x + point.x - drag.startX, 0, 100 - origin.w)),
        y: round(clamp(origin.y + point.y - drag.startY, 0, 100 - origin.h)),
      });
    } else {
      const { origin } = drag;
      this.patch({
        w: round(clamp(origin.w + point.x - drag.startX, 1, 100 - origin.x)),
        h: round(clamp(origin.h + point.y - drag.startY, 1, 100 - origin.y)),
      });
    }
  }

  protected endDrag(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    this.drag = undefined;
    const draft = this.draft();
    // Ein bloßes Antippen der freien Karte erzeugt keine Zone
    if (drag.kind === 'create' && draft && draft.id === null && (draft.w < MIN_SIZE || draft.h < MIN_SIZE)) {
      this.draft.set(null);
    }
  }

  protected cancelDrag(event: PointerEvent): void {
    if (this.drag?.pointerId !== event.pointerId) return;
    this.drag = undefined;
  }

  private blank(x: number, y: number): SceneZone {
    return {
      id: null,
      name: 'Neue Zone',
      map: this.map(),
      x,
      y,
      w: 1,
      h: 1,
      radius: 12,
      active: true,
      requiresItem: '',
      requiresFlag: '',
      setsFlag: '',
      successText: '',
      missingText: '',
      farText: '',
      doneText: '',
    };
  }

  protected patch(patch: Partial<SceneZone>): void {
    this.draft.update((draft) => {
      if (!draft) return draft;
      const next = { ...draft, ...patch };
      next.x = clamp(next.x, 0, 99);
      next.y = clamp(next.y, 0, 99);
      next.w = clamp(next.w, 1, 100 - next.x);
      next.h = clamp(next.h, 1, 100 - next.y);
      return next;
    });
  }

  protected text(event: Event): string {
    const target = event.target;
    return target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
      ? target.value
      : '';
  }

  protected number(event: Event, fallback: number): number {
    const value = Number(this.text(event));
    return Number.isFinite(value) ? value : fallback;
  }

  protected checked(event: Event): boolean {
    return event.target instanceof HTMLInputElement && event.target.checked;
  }

  protected save(): Promise<void> {
    const draft = this.draft();
    if (!draft) return Promise.resolve();
    return this.run(async () => {
      const id = await this.service.save(this.roomCode(), draft);
      await this.load(this.roomCode(), this.map(), this.version, id);
    }, 'Die Zone konnte nicht gespeichert werden. Prüfe Name, Text und Größe.', 'Zone gespeichert.');
  }

  protected remove(): Promise<void> {
    const draft = this.draft();
    if (!draft) return Promise.resolve();
    if (draft.id === null) {
      this.draft.set(null);
      return Promise.resolve();
    }
    const id = draft.id;
    return this.run(async () => {
      await this.service.delete(this.roomCode(), id);
      this.draft.set(null);
      await this.load(this.roomCode(), this.map(), this.version, null);
    }, 'Die Zone konnte nicht gelöscht werden. Bitte versuche es erneut.', 'Zone gelöscht.');
  }

  protected test(): Promise<void> {
    const id = this.draft()?.id;
    if (!id) return Promise.resolve();
    return this.run(async () => {
      await this.service.test(this.roomCode(), id);
      await this.load(this.roomCode(), this.map(), this.version, id);
    }, 'Die Zone konnte nicht getestet werden.', 'Test ausgelöst: Die Gruppe sieht die Einblendung.');
  }

  protected setFlag(flag: string, value: boolean): Promise<void> {
    return this.run(async () => {
      await this.service.setFlag(this.roomCode(), flag, value);
      await this.load(this.roomCode(), this.map(), this.version, null);
    }, 'Der Zustand konnte nicht gespeichert werden. Bitte versuche es erneut.');
  }

  private async run(action: () => Promise<void>, failure: string, success = ''): Promise<void> {
    if (this.busy()) return;
    const version = this.version;
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
      if (version !== this.version) return;
      if (success) {
        this.notice.set(success);
        clearTimeout(this.noticeTimer);
        this.noticeTimer = setTimeout(() => this.notice.set(''), 3500);
      }
    } catch (error) {
      if (version !== this.version) return;
      console.error('Zonen-Aktion fehlgeschlagen:', error);
      this.error.set(failure);
    } finally {
      if (version === this.version) this.busy.set(false);
    }
  }

  /** Die KI sieht sich die Karte an und legt eine neue Zone als Entwurf an; gespeichert wird erst nach der Prüfung. */
  protected async suggestZone(): Promise<void> {
    if (this.generating() || this.busy() || this.loading()) return;
    const key = this.aiKey().trim();
    if (!key) {
      this.aiError.set('Bitte gib den lokalen Zugangsschlüssel aus dem Terminal ein.');
      return;
    }
    const version = this.version;
    const map = this.map();
    this.generating.set(true);
    this.aiError.set('');
    try {
      const suggestion = await this.coDm.suggestZone(
        this.roomCode(),
        map,
        this.aiIdea().trim(),
        this.data()?.zones ?? [],
        key,
      );
      if (version !== this.version) return;
      this.draft.set({ ...this.blank(suggestion.x, suggestion.y), ...suggestion });
      this.notice.set('KI-Vorschlag als Entwurf angelegt: prüfen, anpassen und speichern.');
      clearTimeout(this.noticeTimer);
      this.noticeTimer = setTimeout(() => this.notice.set(''), 6000);
    } catch (error) {
      if (version !== this.version) return;
      console.error('KI-Zone konnte nicht erstellt werden:', error);
      this.aiError.set(
        error instanceof CoDmAccessError
          ? error.message
          : 'Die KI-Zone konnte nicht erstellt werden. Bitte versuche es später erneut.',
      );
    } finally {
      this.generating.set(false);
    }
  }

  protected async enterMapFullscreen(): Promise<void> {
    if (this.mapFullscreen()) return;
    this.panMode.set(false);
    this.zoom.set(MIN_ZOOM);
    this.mapFullscreen.set(true);
    // Die Karte füllt die ganze Höhe; sie beginnt in der Mitte, denn im Hochformat ist sie breiter als der Bildschirm
    afterNextRender(() => this.centerViewport(), { injector: this.injector });
    const stage = this.stage()?.nativeElement;
    if (!stage || typeof stage.requestFullscreen !== 'function') return;
    try {
      await stage.requestFullscreen({ navigationUI: 'hide' });
      this.nativeFullscreen = true;
    } catch (error) {
      // Ohne Browser-Vollbild füllt die Karte den Bildschirm trotzdem
      console.warn('Browser-Vollbild nicht möglich, die Karte füllt den Bildschirm:', error);
    }
  }

  private centerViewport(): void {
    const view = this.viewport()?.nativeElement;
    if (!view) return;
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    view.scrollTop = (view.scrollHeight - view.clientHeight) / 2;
  }

  protected setPanMode(pan: boolean): void {
    this.panMode.set(pan);
    this.drag = undefined;
  }

  // Zoom um die Bildschirmmitte: die Karte wächst um den Punkt, der gerade in der Mitte liegt
  protected zoomBy(factor: number): void {
    const view = this.viewport()?.nativeElement;
    if (!view) return;
    const next = clamp(this.zoom() * factor, MIN_ZOOM, MAX_ZOOM);
    if (next === this.zoom()) return;
    const fx = (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth;
    const fy = (view.scrollTop + view.clientHeight / 2) / view.scrollHeight;
    this.zoom.set(next);
    view.style.setProperty('--zoom', String(next));
    view.scrollLeft = fx * view.scrollWidth - view.clientWidth / 2;
    view.scrollTop = fy * view.scrollHeight - view.clientHeight / 2;
  }

  protected exitMapFullscreen(): void {
    if (!this.mapFullscreen()) return;
    this.mapFullscreen.set(false);
    this.panMode.set(false);
    this.zoom.set(MIN_ZOOM);
    this.viewport()?.nativeElement.style.removeProperty('--zoom');
    this.drag = undefined;
    if (this.nativeFullscreen) {
      this.nativeFullscreen = false;
      if (document.fullscreenElement === this.stage()?.nativeElement) {
        void document.exitFullscreen().catch((error) =>
          console.warn('Vollbild konnte nicht beendet werden:', error),
        );
      }
    }
  }

  // Beendet der Browser das Vollbild selbst (z. B. mit Esc), folgt die Ansicht
  protected syncNativeFullscreen(): void {
    if (this.nativeFullscreen && document.fullscreenElement !== this.stage()?.nativeElement) {
      this.nativeFullscreen = false;
      this.mapFullscreen.set(false);
      this.panMode.set(false);
      this.zoom.set(MIN_ZOOM);
      this.drag = undefined;
    }
  }

  ngOnDestroy(): void {
    this.version++;
    clearTimeout(this.noticeTimer);
    if (this.nativeFullscreen && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }
}
