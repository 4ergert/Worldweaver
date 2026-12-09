import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { GameRoom, GameRoomService } from '../../core/game-room.service';
import {
  Participant,
  ParticipantConnection,
  ParticipantsService,
} from '../../core/participants.service';

@Component({
  selector: 'app-dm-view',
  templateUrl: './dm-view.html',
  styleUrl: './dm-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DmView implements OnInit, OnDestroy {
  private readonly rooms = inject(GameRoomService);
  private readonly participantsService = inject(ParticipantsService);
  private stopWatching?: () => void;
  private destroyed = false;
  private watchVersion = 0;
  protected readonly room = signal<GameRoom | null>(null);
  protected readonly busy = signal(true);
  protected readonly error = signal('');
  protected readonly restoreFailed = signal(false);
  protected readonly participants = signal<Participant[] | null>(null);
  protected readonly participantConnection = signal<ParticipantConnection>('connecting');
  protected readonly participantError = signal('');

  async ngOnInit(): Promise<void> {
    try {
      const room = await this.rooms.restoreRoom('dm');
      if (this.destroyed) return;
      this.room.set(room);
      if (room) void this.watchParticipants(room.code);
    } catch (error) {
      console.error('Spielraum konnte nicht geladen werden:', error);
      this.restoreFailed.set(true);
      this.error.set('Der Spielraum konnte nicht geladen werden. Bitte lade die Seite erneut.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async createRoom(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const room = await this.rooms.createRoom();
      if (this.destroyed) return;
      this.room.set(room);
      void this.watchParticipants(room.code);
    } catch (error) {
      console.error('Spielraum konnte nicht erstellt werden:', error);
      this.error.set(
        'Der Spielraum konnte nicht erstellt werden. Bitte prüfe die Verbindung und versuche es erneut.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected async watchParticipants(code: string): Promise<void> {
    const version = ++this.watchVersion;
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.participants.set(null);
    this.participantError.set('');
    this.participantConnection.set('connecting');
    try {
      const stop = await this.participantsService.watch(code, {
        onParticipants: (participants) => {
          if (this.destroyed || version !== this.watchVersion) return;
          this.participants.set(participants);
          this.participantError.set('');
        },
        onConnection: (status) => {
          if (!this.destroyed && version === this.watchVersion)
            this.participantConnection.set(status);
        },
        onError: (error) => {
          if (this.destroyed || version !== this.watchVersion) return;
          console.error('Teilnehmerliste konnte nicht geladen werden:', error);
          this.participantError.set('Die Teilnehmerliste konnte nicht geladen werden.');
        },
      });
      if (this.destroyed || version !== this.watchVersion) stop();
      else this.stopWatching = stop;
    } catch (error) {
      if (this.destroyed || version !== this.watchVersion) return;
      console.error('Teilnehmerliste konnte nicht verbunden werden:', error);
      this.participantConnection.set('disconnected');
      this.participantError.set('Die Teilnehmerliste konnte nicht verbunden werden.');
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.watchVersion++;
    this.stopWatching?.();
  }
}
