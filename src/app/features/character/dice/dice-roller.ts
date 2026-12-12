import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import {
  DICE_SIDES,
  DiceRollService,
  DiceState,
  DieSides,
  isDieSides,
} from '../../../core/gameplay/dice-roll.service';
import { ParticipantConnection } from '../../../core/rooms/participants.service';
import { D20Die } from './d20-die/d20-die';

@Component({
  selector: 'app-dice-roller',
  imports: [D20Die],
  templateUrl: './dice-roller.html',
  styleUrl: './dice-roller.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiceRoller implements OnDestroy {
  readonly roomCode = input.required<string>();
  readonly mode = input.required<'player' | 'view'>();
  // Der W100 bleibt in der Oberfläche außen vor, der Server akzeptiert ihn weiterhin
  protected readonly dice = DICE_SIDES.filter((die) => die !== 100);
  protected readonly selectedSides = signal<DieSides>(20);
  protected readonly revealedId = signal<string | null>(null);
  protected readonly state = signal<DiceState | null>(null);
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  private readonly service = inject(DiceRollService);
  private version = 0;
  private request = 0;
  private stopWatching?: () => void;

  constructor() {
    effect((onCleanup) => {
      const code = this.roomCode();
      const version = ++this.version;
      untracked(() => void this.connect(code, version));
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
      });
    });
  }

  private async connect(code: string, version: number): Promise<void> {
    this.state.set(null);
    this.saving.set(false);
    this.error.set('');
    this.connection.set('connecting');
    try {
      const state = await this.service.load(code);
      if (version !== this.version) return;
      this.state.set(state);
      const stop = await this.service.watch(state.roomId, {
        onChange: () => void this.refresh(code, version),
        onConnection: (status) => {
          if (version === this.version) this.connection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
    } catch (error) {
      if (version !== this.version) return;
      console.error('Würfel konnten nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set('Der Würfelstatus konnte nicht geladen oder verbunden werden.');
    }
  }

  private async refresh(code: string, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const state = await this.service.load(code);
      if (version !== this.version || request !== this.request) return;
      this.state.set(state);
      this.error.set('');
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('Würfelstatus konnte nicht geladen werden:', error);
      this.state.set(null);
      this.error.set('Der Würfelstatus konnte nicht aktualisiert werden.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.request++;
    void this.connect(this.roomCode(), ++this.version);
  }

  protected async roll(): Promise<void> {
    const sides = this.selectedSides();
    if (this.mode() !== 'player' || this.saving() || !this.state()) return;
    if (!isDieSides(sides)) {
      this.error.set('Bitte wähle einen gültigen Würfel.');
      return;
    }
    const code = this.roomCode();
    const version = this.version;
    this.request++;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.service.roll(code, sides);
      if (version === this.version) await this.refresh(code, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Würfelwurf fehlgeschlagen:', error);
      this.error.set('Der Würfelwurf ist fehlgeschlagen. Bitte versuche es erneut.');
    } finally {
      if (version === this.version) this.saving.set(false);
    }
  }

  ngOnDestroy(): void {
    this.version++;
    this.request++;
    this.stopWatching?.();
  }
}
