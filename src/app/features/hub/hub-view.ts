import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CharactersService } from '../../core/characters/characters.service';
import { GameRoom, GameRoomService } from '../../core/rooms/game-room.service';

interface PlayerEntry {
  room: GameRoom;
  characterName: string | null;
}

@Component({
  selector: 'app-hub-view',
  imports: [RouterLink],
  templateUrl: './hub-view.html',
  styleUrl: './hub-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HubView implements OnInit {
  private readonly rooms = inject(GameRoomService);
  private readonly characters = inject(CharactersService);
  private readonly router = inject(Router);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly playerEntries = signal<PlayerEntry[]>([]);
  protected readonly dmRooms = signal<GameRoom[]>([]);

  async ngOnInit(): Promise<void> {
    try {
      const [playerRooms, dmRooms] = await Promise.all([
        this.rooms.listRooms('player'),
        this.rooms.listRooms('dm'),
      ]);
      const entries = await Promise.all(
        playerRooms.map(async (room) => ({
          room,
          characterName: (await this.characters.load(room.code))?.name ?? null,
        })),
      );
      this.playerEntries.set(entries);
      this.dmRooms.set(dmRooms);
    } catch (error) {
      console.error('Startübersicht konnte nicht geladen werden:', error);
      this.error.set('Die Übersicht konnte nicht geladen werden. Bitte lade die Seite erneut.');
    } finally {
      this.loading.set(false);
    }
  }

  protected open(room: GameRoom): void {
    this.rooms.rememberRoom(room);
    void this.router
      .navigateByUrl(room.role === 'dm' ? '/spielleitung' : '/charakter')
      .catch((error) => console.error('Ansicht konnte nicht geöffnet werden:', error));
  }
}
