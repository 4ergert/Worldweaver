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
import {
  GlowMushroom,
  GlowMushroomId,
  GlowMushroomsService,
} from '../../../core/campaign/glow-mushrooms.service';
import { ParticipantConnection } from '../../../core/rooms/participants.service';

@Component({
  selector: 'app-glow-mushrooms',
  templateUrl: './glow-mushrooms.html',
  styleUrl: './glow-mushrooms.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlowMushroomsView implements OnDestroy {
  readonly roomCode = input.required<string>();
  readonly roomId = input.required<string>();
  readonly mode = input.required<'map' | 'dm'>();
  readonly state = signal<GlowMushroom[] | null>(null);
  readonly saving = signal(false);
  readonly thirdVisible = computed(
    () => this.state()?.some((mushroom) => mushroom.id === 3 && mushroom.visible) ?? false,
  );
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly error = signal('');
  private readonly service = inject(GlowMushroomsService);
  private version = 0;
  private request = 0;
  private stopWatching?: () => void;

  constructor() {
    effect((onCleanup) => {
      const code = this.roomCode();
      const roomId = this.roomId();
      const includeHidden = this.mode() === 'dm';
      const version = ++this.version;
      untracked(() => void this.connect(code, roomId, includeHidden, version));
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
      });
    });
  }

  private async connect(
    code: string,
    roomId: string,
    includeHidden: boolean,
    version: number,
  ): Promise<void> {
    this.state.set(null);
    this.saving.set(false);
    this.error.set('');
    this.connection.set('connecting');
    try {
      const stop = await this.service.watch(roomId, {
        onChange: () => void this.refresh(code, includeHidden, version),
        onConnection: (status) => {
          if (version === this.version) this.connection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
      if (version === this.version) await this.refresh(code, includeHidden, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Glühpilze konnten nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set('Die Glühpilze konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  private async refresh(code: string, includeHidden: boolean, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const mushrooms = await this.service.load(code, includeHidden);
      if (version !== this.version || request !== this.request) return;
      this.state.set(mushrooms);
      this.error.set('');
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('Glühpilze konnten nicht geladen werden:', error);
      this.state.set(null);
      this.error.set('Die Glühpilze konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    const version = ++this.version;
    this.request++;
    void this.connect(this.roomCode(), this.roomId(), this.mode() === 'dm', version);
  }

  async collect(id: GlowMushroomId, action?: () => Promise<void>): Promise<void> {
    const mushroom = this.state()?.find((item) => item.id === id);
    if (this.mode() !== 'map' || this.saving() || !mushroom?.visible || mushroom.collected) return;
    await this.save(action ?? (() => this.service.setCollected(this.roomCode(), id, true)));
  }

  protected async restore(mushroom: GlowMushroom): Promise<void> {
    if (this.mode() !== 'dm' || this.saving() || !mushroom.collected) return;
    await this.save(() => this.service.setCollected(this.roomCode(), mushroom.id, false));
  }

  protected async setThirdVisible(visible: boolean): Promise<void> {
    const third = this.state()?.find((mushroom) => mushroom.id === 3);
    if (this.mode() !== 'dm' || this.saving() || !third || third.visible === visible) return;
    await this.save(() => this.service.setThirdVisible(this.roomCode(), visible));
  }

  private async save(action: () => Promise<void>): Promise<void> {
    const version = this.version;
    const code = this.roomCode();
    const includeHidden = this.mode() === 'dm';
    this.request++;
    this.saving.set(true);
    this.error.set('');
    try {
      await action();
      if (version === this.version) await this.refresh(code, includeHidden, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Glühpilze konnten nicht gespeichert werden:', error);
      if (
        typeof error === 'object' && error !== null && 'code' in error &&
        error.code === 'P0001' && 'message' in error &&
        error.message === 'Active player character required'
      ) {
        this.error.set('Zum Einsammeln benötigst du einen eigenen Charakter in dieser Gruppe.');
      } else {
        this.error.set('Die Änderung konnte nicht gespeichert werden. Bitte versuche es erneut.');
      }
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
