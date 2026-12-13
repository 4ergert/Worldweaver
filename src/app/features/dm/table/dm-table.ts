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
import { ParticipantConnection } from '../../../core/rooms/participants.service';
import { TableService, TableState, tableLink } from '../../../core/table/table.service';
import { WorldService } from '../../../core/world/world.service';

interface TabletCode {
  link: string;
  image: string;
  expiresAt: Date;
}

/** Koppelt Tisch-Tablets per QR-Code und steuert, was dort passiert. */
@Component({
  selector: 'app-dm-table',
  templateUrl: './dm-table.html',
  styleUrl: './dm-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DmTable implements OnDestroy {
  readonly roomCode = input.required<string>();

  protected readonly state = signal<TableState | null>(null);
  protected readonly code = signal<TabletCode | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly copied = signal(false);
  // Entwurf im Textfeld; null zeigt den aktuell auf dem Tablet sichtbaren Hinweis
  protected readonly draft = signal<string | null>(null);
  protected readonly connection = signal<ParticipantConnection>('connecting');
  private readonly table = inject(TableService);
  private readonly worlds = inject(WorldService);
  private version = 0;
  private request = 0;
  private stopWatching?: () => void;
  private copyTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect((onCleanup) => {
      const roomCode = this.roomCode();
      const version = ++this.version;
      untracked(() => {
        this.code.set(null);
        this.state.set(null);
        void this.connect(roomCode, version);
      });
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
      });
    });
  }

  private async connect(roomCode: string, version: number): Promise<void> {
    this.error.set('');
    this.connection.set('connecting');
    try {
      const world = await this.worlds.load(roomCode);
      if (version !== this.version) return;
      const stop = await this.worlds.watch(world.roomId, {
        onChange: () => void this.refresh(roomCode, version),
        onConnection: (status) => {
          if (version === this.version) this.connection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
      await this.refresh(roomCode, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Tisch-Tablet konnte nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set('Der Tischstatus konnte nicht geladen werden.');
    }
  }

  private async refresh(roomCode: string, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const state = await this.table.state(roomCode);
      if (version !== this.version || request !== this.request) return;
      this.state.set(state);
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('Tischstatus konnte nicht geladen werden:', error);
      this.error.set('Der Tischstatus konnte nicht geladen werden.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    void this.connect(this.roomCode(), ++this.version);
  }

  protected async showCode(): Promise<void> {
    await this.run(async () => {
      const created = await this.table.createToken(this.roomCode());
      const link = tableLink(created.token);
      // Das CommonJS-Paket liefert seine Funktionen im gebündelten Build unter "default"
      const module = await import('qrcode');
      const qr = module.default;
      const image = await qr.toDataURL(link, { margin: 2, width: 360, errorCorrectionLevel: 'M' });
      this.code.set({ link, image, expiresAt: created.expiresAt });
      this.copied.set(false);
    }, 'Der QR-Code konnte nicht erstellt werden. Bitte versuche es erneut.');
  }

  protected hideCode(): void {
    this.code.set(null);
  }

  protected async copyLink(): Promise<void> {
    const code = this.code();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code.link);
      this.copied.set(true);
      clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.copied.set(false), 3000);
    } catch (error) {
      console.error('Link konnte nicht kopiert werden:', error);
      this.error.set('Der Link konnte nicht kopiert werden. Markiere ihn und kopiere ihn von Hand.');
    }
  }

  protected async disconnect(): Promise<void> {
    await this.run(async () => {
      await this.table.revoke(this.roomCode());
      this.code.set(null);
      await this.refresh(this.roomCode(), this.version);
    }, 'Die Tische konnten nicht getrennt werden. Bitte versuche es erneut.');
  }

  protected async setMoves(allow: boolean): Promise<void> {
    await this.run(async () => {
      await this.table.setMoves(this.roomCode(), allow);
      await this.refresh(this.roomCode(), this.version);
    }, 'Die Einstellung konnte nicht gespeichert werden. Bitte versuche es erneut.');
  }

  protected async setHint(text: string): Promise<void> {
    await this.run(async () => {
      await this.table.setHint(this.roomCode(), text);
      this.draft.set(null);
      await this.refresh(this.roomCode(), this.version);
    }, 'Der Hinweis konnte nicht gespeichert werden. Bitte versuche es erneut.');
  }

  private async run(action: () => Promise<void>, failure: string): Promise<void> {
    if (this.busy()) return;
    const version = this.version;
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
    } catch (error) {
      if (version !== this.version) return;
      console.error('Tisch-Aktion fehlgeschlagen:', error);
      this.error.set(failure);
    } finally {
      if (version === this.version) this.busy.set(false);
    }
  }

  ngOnDestroy(): void {
    this.version++;
    this.request++;
    this.stopWatching?.();
    clearTimeout(this.copyTimer);
  }
}
