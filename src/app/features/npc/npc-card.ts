import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  untracked,
} from '@angular/core';
import { NpcInteractionService, NpcProfile } from '../../core/npc/npc-interaction.service';

/** Karte eines NSC mit Beschreibung und den vom DM freigegebenen Fragen. */
@Component({
  selector: 'app-npc-card',
  templateUrl: './npc-card.html',
  styleUrl: './npc-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.table]': 'table()',
    '(document:keydown.escape)': 'closed.emit()',
  },
})
export class NpcCard implements OnDestroy {
  readonly roomCode = input.required<string>();
  readonly npcKey = input.required<string>();
  /** Große Darstellung für das Tisch-Tablet. */
  readonly table = input(false);
  readonly closed = output<void>();

  protected readonly profile = signal<NpcProfile | null>(null);
  protected readonly error = signal('');
  protected readonly asking = signal(false);
  private readonly service = inject(NpcInteractionService);
  private version = 0;
  private request = 0;
  private stopWatching?: () => void;

  constructor() {
    effect((onCleanup) => {
      const code = this.roomCode();
      const key = this.npcKey();
      const version = ++this.version;
      untracked(() => void this.connect(code, key, version));
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
      });
    });
  }

  private async connect(code: string, key: string, version: number): Promise<void> {
    this.profile.set(null);
    this.error.set('');
    try {
      const profile = await this.service.profile(code, key);
      if (version !== this.version) return;
      this.profile.set(profile);
      const stop = await this.service.watch(profile.roomId, {
        onChange: () => void this.refresh(code, key, version),
        onConnection: () => undefined,
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
    } catch (error) {
      if (version !== this.version) return;
      console.error('NSC-Karte konnte nicht geladen werden:', error);
      this.error.set('Diese Figur kann gerade nicht angesprochen werden.');
    }
  }

  private async refresh(code: string, key: string, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const profile = await this.service.profile(code, key);
      if (version !== this.version || request !== this.request) return;
      this.profile.set(profile);
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('NSC-Karte konnte nicht aktualisiert werden:', error);
      this.profile.set(null);
      this.error.set('Diese Figur kann gerade nicht angesprochen werden.');
    }
  }

  protected async ask(topicId: string): Promise<void> {
    if (this.asking()) return;
    this.asking.set(true);
    this.error.set('');
    try {
      await this.service.ask(this.roomCode(), topicId);
      this.closed.emit();
    } catch (error) {
      console.error('Frage konnte nicht gestellt werden:', error);
      this.error.set('Die Frage konnte nicht gestellt werden. Bitte versuche es erneut.');
    } finally {
      this.asking.set(false);
    }
  }

  ngOnDestroy(): void {
    this.version++;
    this.request++;
    this.stopWatching?.();
  }
}
