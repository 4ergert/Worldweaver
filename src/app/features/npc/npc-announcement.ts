import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { NpcAnnouncement, NpcInteractionService } from '../../core/npc/npc-interaction.service';

/** Blendet Antworten und Gegenstandsübergaben von NSC für die ganze Gruppe ein. */
@Component({
  selector: 'app-npc-announcement',
  templateUrl: './npc-announcement.html',
  styleUrl: './npc-announcement.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.table]': 'mode() === "table"', '[class.visible]': 'visible() !== null' },
})
export class NpcAnnouncementView implements OnDestroy {
  readonly roomCode = input.required<string>();
  readonly mode = input<'player' | 'table' | 'dm'>('player');

  protected readonly current = signal<NpcAnnouncement | null>(null);
  protected readonly dismissed = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly clearing = signal(false);
  protected readonly visible = computed(() => {
    const announcement = this.current();
    return announcement && announcement.id !== this.dismissed() ? announcement : null;
  });
  private readonly service = inject(NpcInteractionService);
  private version = 0;
  private request = 0;
  private first = true;
  private stopWatching?: () => void;

  constructor() {
    effect((onCleanup) => {
      const code = this.roomCode();
      const version = ++this.version;
      untracked(() => {
        this.first = true;
        this.current.set(null);
        void this.connect(code, version);
      });
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
      });
    });
  }

  private async connect(code: string, version: number): Promise<void> {
    try {
      const { roomId } = await this.load(code, version);
      if (version !== this.version) return;
      const stop = await this.service.watch(roomId, {
        onChange: () => void this.load(code, version),
        onConnection: () => undefined,
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
    } catch (error) {
      if (version !== this.version) return;
      console.error('NSC-Einblendung konnte nicht verbunden werden:', error);
    }
  }

  private async load(code: string, version: number): Promise<{ roomId: string }> {
    const request = ++this.request;
    const result = await this.service.announcement(code);
    if (version === this.version && request === this.request) {
      // Eine schon vorhandene, ältere Einblendung wird beim Öffnen nicht erneut gezeigt
      if (this.first && result.announcement) this.dismissed.set(result.announcement.id);
      this.first = false;
      this.current.set(result.announcement);
    }
    return result;
  }

  protected dismiss(): void {
    const announcement = this.current();
    if (announcement) this.dismissed.set(announcement.id);
  }

  protected async clearForAll(): Promise<void> {
    if (this.clearing()) return;
    this.clearing.set(true);
    this.error.set('');
    try {
      await this.service.clearAnnouncement(this.roomCode());
    } catch (error) {
      console.error('Einblendung konnte nicht ausgeblendet werden:', error);
      this.error.set('Die Einblendung konnte nicht für alle ausgeblendet werden.');
    } finally {
      this.clearing.set(false);
    }
  }

  ngOnDestroy(): void {
    this.version++;
    this.request++;
    this.stopWatching?.();
  }
}
