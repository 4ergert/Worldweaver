import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { GameRoom, GameRoomService } from '../../core/rooms/game-room.service';
import {
  Participant,
  ParticipantConnection,
  ParticipantsService,
} from '../../core/rooms/participants.service';
import { WorldEditor } from './world-editor/world-editor';
import { CampaignView } from './campaign/campaign-view';
import { DmCharacters } from './characters/dm-characters';
import { DmTable } from './table/dm-table';
import { NpcManager } from './npc/npc-manager';
import { SceneEditor } from './zones/scene-editor';
import { DiceRoller } from '../character/dice/dice-roller';
import { QuestJournalView } from '../quests/quest-journal';
import { AuthService } from '../../core/auth/auth.service';
import { FullscreenService } from '../../core/fullscreen.service';
import { TabBar, TabItem } from '../../shared/tab-bar/tab-bar';

const DM_TABS = [
  { id: 'campaign', label: 'Kampagne', icon: 'combat' },
  { id: 'npc', label: 'NSC', icon: 'notes' },
  { id: 'zones', label: 'Zonen', icon: 'skills' },
  { id: 'table', label: 'Tisch', icon: 'inventory' },
  { id: 'characters', label: 'Charaktere', icon: 'character' },
  { id: 'quests', label: 'Questlog', icon: 'quests' },
  { id: 'dice', label: 'Würfel', icon: 'dice' },
  { id: 'world', label: 'Welt', icon: 'map' },
  { id: 'ai', label: 'KI-Co', icon: 'skills' },
  { id: 'menu', label: 'Menü', icon: 'menu' },
] as const satisfies readonly TabItem[];
type DmTab = (typeof DM_TABS)[number]['id'];

@Component({
  selector: 'app-dm-view',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TabBar,
    WorldEditor,
    CampaignView,
    DmCharacters,
    DmTable,
    NpcManager,
    SceneEditor,
    DiceRoller,
    QuestJournalView,
  ],
  templateUrl: './dm-view.html',
  styleUrl: './dm-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DmView implements OnInit, OnDestroy {
  private readonly rooms = inject(GameRoomService);
  private readonly participantsService = inject(ParticipantsService);
  protected readonly auth = inject(AuthService);
  protected readonly fullscreen = inject(FullscreenService);
  protected readonly tabs = DM_TABS;
  // Ohne Gruppe beginnt die Spielleitung im Menü, wo sie eine Gruppe wählt oder erstellt
  protected readonly tab = signal<DmTab>('menu');
  protected readonly signOutError = signal('');
  private stopWatching?: () => void;
  private stopPresence?: () => void;
  private destroyed = false;
  private watchVersion = 0;
  private presenceVersion = 0;
  protected readonly room = signal<GameRoom | null>(null);
  protected readonly groups = signal<GameRoom[]>([]);
  protected readonly creating = signal(false);
  protected readonly groupName = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(60)],
  });
  protected readonly selectionError = signal('');
  protected readonly busy = signal(true);
  protected readonly error = signal('');
  protected readonly restoreFailed = signal(false);
  protected readonly participants = signal<Participant[] | null>(null);
  protected readonly participantConnection = signal<ParticipantConnection>('connecting');
  protected readonly participantError = signal('');
  protected readonly onlinePlayers = signal<string[]>([]);
  protected readonly presenceConnection = signal<ParticipantConnection>('connecting');
  protected readonly selectedParticipant = signal<Participant | null>(null);
  protected readonly removing = signal(false);
  protected readonly removalError = signal('');

  async ngOnInit(): Promise<void> {
    try {
      const groups = await this.rooms.listRooms('dm');
      if (this.destroyed) return;
      this.groups.set(groups);
      const room = this.rooms.selectedRoom('dm', groups);
      if (room) {
        this.openRoom(room);
        this.tab.set('campaign');
      } else this.creating.set(true);
    } catch (error) {
      console.error('Spielraum konnte nicht geladen werden:', error);
      this.restoreFailed.set(true);
      this.error.set('Der Spielraum konnte nicht geladen werden. Bitte lade die Seite erneut.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async createRoom(): Promise<void> {
    if (this.removing()) return;
    if (this.groupName.invalid || !this.groupName.value.trim()) {
      this.error.set('Bitte gib einen Gruppennamen mit höchstens 60 Zeichen ein.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const room = await this.rooms.createRoom(this.groupName.value);
      if (this.destroyed) return;
      this.groups.update((groups) => [room, ...groups]);
      this.openRoom(room);
      this.groupName.reset();
      this.creating.set(false);
    } catch (error) {
      console.error('Spielraum konnte nicht erstellt werden:', error);
      this.error.set(
        'Der Spielraum konnte nicht erstellt werden. Bitte prüfe die Verbindung und versuche es erneut.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected selectTab(id: string): void {
    const tab = DM_TABS.find((item) => item.id === id);
    if (tab) this.tab.set(tab.id);
  }

  protected async signOut(): Promise<void> {
    this.signOutError.set('');
    try {
      await this.auth.signOut();
    } catch (error) {
      console.error('Abmeldung fehlgeschlagen:', error);
      this.signOutError.set('Die Abmeldung ist fehlgeschlagen. Bitte versuche es erneut.');
    }
  }

  protected selectGroup(code: string): void {
    const room = this.groups().find((group) => group.code === code);
    if (!room || room.code === this.room()?.code) return;
    this.error.set('');
    this.creating.set(false);
    this.openRoom(room);
  }

  private openRoom(room: GameRoom): void {
    this.room.set(room);
    this.selectedParticipant.set(null);
    this.removalError.set('');
    this.selectionError.set('');
    try {
      this.rooms.rememberRoom(room);
    } catch (error) {
      console.error('Gruppenauswahl konnte nicht gespeichert werden:', error);
      this.selectionError.set(
        'Die Gruppenauswahl konnte für diese Sitzung nicht gespeichert werden.',
      );
    }
    void this.watchParticipants(room.code);
    void this.watchPresence(room.code);
  }

  protected async watchPresence(code: string): Promise<void> {
    const version = ++this.presenceVersion;
    this.stopPresence?.();
    this.stopPresence = undefined;
    this.onlinePlayers.set([]);
    this.presenceConnection.set('connecting');
    try {
      const stop = await this.participantsService.watchPresence(code, {
        onPlayers: (players) => {
          if (!this.destroyed && version === this.presenceVersion) this.onlinePlayers.set(players);
        },
        onConnection: (status) => {
          if (!this.destroyed && version === this.presenceVersion)
            this.presenceConnection.set(status);
        },
        onError: (error) => {
          if (this.destroyed || version !== this.presenceVersion) return;
          console.error('Online-Status konnte nicht geladen werden:', error);
          this.presenceConnection.set('disconnected');
        },
      });
      if (this.destroyed || version !== this.presenceVersion) stop();
      else this.stopPresence = stop;
    } catch (error) {
      if (this.destroyed || version !== this.presenceVersion) return;
      console.error('Online-Status konnte nicht verbunden werden:', error);
      this.presenceConnection.set('disconnected');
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

  protected selectParticipant(participant: Participant | null): void {
    this.selectedParticipant.set(participant);
    this.removalError.set('');
  }

  protected async removeParticipant(code: string, participant: Participant): Promise<void> {
    if (this.removing()) return;
    this.removing.set(true);
    this.removalError.set('');
    try {
      await this.participantsService.remove(code, participant.id);
      if (this.destroyed) return;
      this.selectedParticipant.set(null);
      await this.watchParticipants(code);
    } catch (error) {
      console.error('Spieler konnte nicht entfernt werden:', error);
      if (!this.destroyed) {
        this.removalError.set(
          'Der Spieler konnte nicht entfernt werden. Bitte versuche es erneut.',
        );
      }
    } finally {
      this.removing.set(false);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.watchVersion++;
    this.presenceVersion++;
    this.stopWatching?.();
    this.stopPresence?.();
  }
}
