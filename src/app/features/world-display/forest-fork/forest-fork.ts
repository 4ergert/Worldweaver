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
  ForestFork,
  ForestForkService,
  ForestPathId,
  forestPaths,
} from '../../../core/campaign/forest-fork.service';
import { ParticipantConnection } from '../../../core/rooms/participants.service';

@Component({
  selector: 'app-forest-fork',
  templateUrl: './forest-fork.html',
  styleUrl: './forest-fork.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForestForkView implements OnDestroy {
  readonly roomCode = input.required<string>();
  readonly roomId = input.required<string>();
  readonly mode = input.required<'map' | 'dm'>();
  readonly state = signal<ForestFork | null>(null);
  readonly saving = signal(false);
  protected readonly paths = forestPaths;
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly error = signal('');
  private readonly service = inject(ForestForkService);
  private version = 0;
  private request = 0;
  private stopWatching?: () => void;

  constructor() {
    effect((onCleanup) => {
      const code = this.roomCode();
      const roomId = this.roomId();
      const version = ++this.version;
      untracked(() => void this.connect(code, roomId, version));
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
      });
    });
  }

  protected name(path: ForestPathId): string {
    return forestPaths.find((item) => item.id === path)?.name ?? path;
  }

  protected hasHint(path: ForestPathId): boolean {
    return this.state()?.hints.some((hint) => hint.path === path) ?? false;
  }

  private async connect(code: string, roomId: string, version: number): Promise<void> {
    this.state.set(null);
    this.saving.set(false);
    this.error.set('');
    this.connection.set('connecting');
    try {
      const stop = await this.service.watch(roomId, {
        onChange: () => void this.refresh(code, version),
        onConnection: (status) => {
          if (version === this.version) this.connection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
      if (version === this.version) await this.refresh(code, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Weggabelung konnte nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set('Die Weggabelung konnte nicht geladen werden. Bitte versuche es erneut.');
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
      console.error('Weggabelung konnte nicht geladen werden:', error);
      this.state.set(null);
      this.error.set('Die Weggabelung konnte nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    const version = ++this.version;
    this.request++;
    void this.connect(this.roomCode(), this.roomId(), version);
  }

  async choose(path: ForestPathId): Promise<void> {
    if (
      this.mode() !== 'map' ||
      this.saving() ||
      !this.state() ||
      this.state()?.selectedPath === path
    )
      return;
    await this.save(() => this.service.select(this.roomCode(), path));
  }

  protected async setHint(path: ForestPathId, visible: boolean): Promise<void> {
    if (this.mode() !== 'dm' || this.saving() || !this.state() || this.hasHint(path) === visible)
      return;
    await this.save(() => this.service.setHintVisible(this.roomCode(), path, visible));
  }

  private async save(action: () => Promise<void>): Promise<void> {
    const version = this.version;
    const code = this.roomCode();
    this.request++;
    this.saving.set(true);
    this.error.set('');
    try {
      await action();
      if (version === this.version) await this.refresh(code, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Weggabelung konnte nicht gespeichert werden:', error);
      this.error.set('Die Änderung konnte nicht gespeichert werden. Bitte versuche es erneut.');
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
