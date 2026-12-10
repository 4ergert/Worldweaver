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
import { NpcToken, NpcTokensService } from '../../../core/world/npc-tokens.service';
import { TokenMap } from '../../../core/world/map-tokens.service';
import { ParticipantConnection } from '../../../core/rooms/participants.service';

@Component({
  selector: 'app-npc-controls',
  templateUrl: './npc-controls.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NpcControls implements OnDestroy {
  readonly roomCode = input.required<string>();
  readonly roomId = input.required<string>();
  readonly map = input.required<TokenMap>();
  readonly title = input.required<string>();
  private readonly npcs = inject(NpcTokensService);
  private version = 0;
  private request = 0;
  private stopWatching?: () => void;
  protected readonly tokens = signal<NpcToken[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly connection = signal<ParticipantConnection>('connecting');

  constructor() {
    effect((onCleanup) => {
      const roomId = this.roomId();
      const map = this.map();
      this.roomCode();
      const version = ++this.version;
      untracked(() => void this.connect(roomId, map, version));
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
      });
    });
  }

  private async connect(roomId: string, map: TokenMap, version: number): Promise<void> {
    this.tokens.set([]);
    this.saving.set(false);
    this.error.set('');
    this.connection.set('connecting');
    try {
      const stop = await this.npcs.watch(roomId, {
        onChange: () => void this.refresh(roomId, map, version),
        onConnection: (status) => {
          if (version === this.version) this.connection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
      if (version === this.version) await this.refresh(roomId, map, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('NSC-Steuerung konnte nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set('Die NSC konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  private async refresh(roomId: string, map: TokenMap, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const tokens = await this.npcs.load(roomId, map, false);
      if (version !== this.version || request !== this.request) return;
      this.tokens.set(tokens);
      this.error.set('');
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('NSC konnten nicht geladen werden:', error);
      this.tokens.set([]);
      this.error.set('Die NSC konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    const version = ++this.version;
    this.request++;
    void this.connect(this.roomId(), this.map(), version);
  }

  protected async setVisible(token: NpcToken, visible: boolean): Promise<void> {
    if (this.saving() || token.visible === visible) return;
    const version = this.version;
    const roomId = this.roomId();
    const map = this.map();
    this.request++;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.npcs.setVisible(this.roomCode(), map, token.key, visible);
      if (version !== this.version) return;
      await this.refresh(roomId, map, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('NSC-Sichtbarkeit konnte nicht gespeichert werden:', error);
      this.error.set(
        'Die NSC-Sichtbarkeit konnte nicht gespeichert werden. Bitte versuche es erneut.',
      );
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
