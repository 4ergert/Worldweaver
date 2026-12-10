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
import { CampaignFinale, CampaignFinaleService } from '../../../core/campaign/campaign-finale.service';
import { ParticipantConnection } from '../../../core/rooms/participants.service';

@Component({
  selector: 'app-campaign-finale',
  templateUrl: './campaign-finale.html',
  styleUrl: './campaign-finale.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampaignFinaleView implements OnDestroy {
  readonly roomCode = input.required<string>();
  readonly roomId = input.required<string>();
  readonly mode = input.required<'map' | 'dm'>();
  protected readonly state = signal<CampaignFinale | null>(null);
  protected readonly saving = signal(false);
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly error = signal('');
  private readonly service = inject(CampaignFinaleService);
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
      console.error('Kampagnenabschluss konnte nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set(
        'Der Kampagnenabschluss konnte nicht geladen werden. Bitte versuche es erneut.',
      );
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
      console.error('Kampagnenabschluss konnte nicht geladen werden:', error);
      this.state.set(null);
      this.error.set(
        'Der Kampagnenabschluss konnte nicht geladen werden. Bitte versuche es erneut.',
      );
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    const version = ++this.version;
    this.request++;
    void this.connect(this.roomCode(), this.roomId(), version);
  }

  protected async setVisible(visible: boolean): Promise<void> {
    const state = this.state();
    if (this.mode() !== 'dm' || this.saving() || !state || Boolean(state.text) === visible) return;
    const version = this.version;
    const code = this.roomCode();
    this.request++;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.service.setVisible(code, visible);
      if (version === this.version) await this.refresh(code, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Kampagnenabschluss konnte nicht gespeichert werden:', error);
      this.error.set(
        'Der Abschlusstext konnte nicht gespeichert werden. Bitte versuche es erneut.',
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
