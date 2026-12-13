import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { FullscreenService } from '../../core/fullscreen.service';
import { GameRoom, GameRoomService } from '../../core/rooms/game-room.service';
import { ParticipantConnection, ParticipantsService } from '../../core/rooms/participants.service';
import {
  CHARACTER_CLASSES,
  CHARACTER_SPECIES,
  CharactersService,
  LoadedCharacter,
} from '../../core/characters/characters.service';
import { InventoryView } from './inventory/inventory-view';
import { CharacterNotesView } from './notes/character-notes';
import { DiceRoller } from './dice/dice-roller';
import { QuestJournalView } from '../quests/quest-journal';
import { WorldDisplay } from '../world-display/world-display';
import { NpcAnnouncementView } from '../npc/npc-announcement';
import { WorldService } from '../../core/world/world.service';
import { ResourceBar } from './resource-bar/resource-bar';
import { ProfileAvatar } from './profile-avatar/profile-avatar';

function statControl(min = 0): FormControl<number | null> {
  return new FormControl<number | null>(null, [
    Validators.min(min), Validators.max(100), Validators.pattern(/^\d+$/),
  ]);
}

const PLAYER_TABS = [
  { id: 'character', label: 'Charakter' },
  { id: 'inventory', label: 'Inventar' },
  { id: 'dice', label: 'Würfeln' },
  { id: 'map', label: 'Karte' },
  { id: 'quests', label: 'Questlog' },
  { id: 'combat', label: 'Kampf' },
  { id: 'skills', label: 'Fähigkeiten' },
  { id: 'notes', label: 'Notizen' },
  { id: 'menu', label: 'Menü' },
] as const;
type PlayerTab = (typeof PLAYER_TABS)[number]['id'];

@Component({
  selector: 'app-character-view',
  imports: [
    ReactiveFormsModule,
    NgTemplateOutlet,
    RouterLink,
    InventoryView,
    CharacterNotesView,
    DiceRoller,
    QuestJournalView,
    WorldDisplay,
    NpcAnnouncementView,
    ResourceBar,
    ProfileAvatar,
  ],
  templateUrl: './character-view.html',
  styleUrl: './character-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CharacterView implements OnInit, OnDestroy {
  private readonly rooms = inject(GameRoomService);
  private readonly participantsService = inject(ParticipantsService);
  private readonly characters = inject(CharactersService);
  private readonly worlds = inject(WorldService);
  private stopLevelWatching?: () => void;
  private levelWatchVersion = 0;
  protected readonly auth = inject(AuthService);
  protected readonly fullscreen = inject(FullscreenService);
  protected readonly tabs = PLAYER_TABS;
  protected readonly tab = signal<PlayerTab>('character');
  protected readonly signOutError = signal('');
  private stopWatching?: () => void;
  private stopPresenceWatching?: () => void;
  private watchVersion = 0;
  private presenceVersion = 0;
  private presencePending = false;
  private destroyed = false;
  private characterVersion = 0;
  protected readonly speciesOptions = CHARACTER_SPECIES;
  protected readonly classOptions = CHARACTER_CLASSES;
  protected readonly character = signal<LoadedCharacter | null>(null);
  protected readonly characterLoading = signal(false);
  protected readonly characterSaving = signal(false);
  protected readonly characterError = signal('');
  protected readonly characterEditing = signal(false);
  protected readonly characterForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(60)],
    }),
    species: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    characterClass: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    hpCurrent: statControl(),
    hpMax: statControl(1),
    strength: statControl(),
    dexterity: statControl(),
    constitution: statControl(),
    intelligence: statControl(),
    wisdom: statControl(),
    charisma: statControl(),
  });
  protected readonly room = signal<GameRoom | null>(null);
  protected readonly groups = signal<GameRoom[]>([]);
  protected readonly joining = signal(false);
  protected readonly selectionError = signal('');
  protected readonly busy = signal(true);
  protected readonly error = signal('');
  protected readonly restoreFailed = signal(false);
  protected readonly membershipConnection = signal<ParticipantConnection>('connecting');
  protected readonly membershipError = signal('');
  protected readonly presenceConnection = signal<ParticipantConnection>('connecting');
  protected readonly presenceError = signal('');
  protected readonly form = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[0-9a-fA-F]{10}$/)],
    }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(40)],
    }),
  });

  async ngOnInit(): Promise<void> {
    try {
      const groups = await this.rooms.listRooms('player');
      if (this.destroyed) return;
      this.groups.set(groups);
      const room = this.rooms.selectedRoom('player', groups);
      if (room) this.openRoom(room);
      else this.joining.set(true);
    } catch (error) {
      console.error('Spielraum konnte nicht geladen werden:', error);
      this.restoreFailed.set(true);
      this.error.set('Der Spielraum konnte nicht geladen werden. Bitte lade die Seite erneut.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async joinRoom(): Promise<void> {
    if (this.form.invalid || !this.form.controls.name.value.trim()) {
      this.error.set('Bitte gib einen gültigen Raumcode und einen Anzeigenamen ein.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const room = await this.rooms.joinRoom(
        this.form.controls.code.value,
        this.form.controls.name.value,
      );
      if (this.destroyed) return;
      this.groups.update((groups) => [room, ...groups.filter((group) => group.code !== room.code)]);
      this.openRoom(room);
      this.joining.set(false);
    } catch (error) {
      console.error('Beitritt fehlgeschlagen:', error);
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P0001' &&
        'message' in error &&
        error.message === 'The DM cannot join their own room as a player'
      ) {
        this.error.set(
          'Diese Browsersitzung gehört zur Spielleitung. Öffne die Spieleransicht in einem privaten Fenster oder einem anderen Browserprofil.',
        );
      } else {
        this.error.set(
          'Der Beitritt ist fehlgeschlagen. Bitte prüfe den Raumcode und die Verbindung.',
        );
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected selectTab(id: PlayerTab, event: Event): void {
    this.tab.set(id);
    (event.currentTarget as HTMLElement | null)?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  }

  protected scrollTabsWithWheel(event: WheelEvent): void {
    const bar = event.currentTarget as HTMLElement;
    if (event.deltaX !== 0 || bar.scrollWidth <= bar.clientWidth) return;
    event.preventDefault();
    bar.scrollLeft += event.deltaY;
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
    this.joining.set(false);
    this.openRoom(room);
  }

  private openRoom(room: GameRoom): void {
    this.room.set(room);
    this.tab.set('character');
    if (room.role === 'player') {
      void this.loadCharacter(room.code);
      void this.watchLevel(room.code);
    }
    this.selectionError.set('');
    try {
      this.rooms.rememberRoom(room);
    } catch (error) {
      console.error('Gruppenauswahl konnte nicht gespeichert werden:', error);
      this.selectionError.set(
        'Die Gruppenauswahl konnte für diese Sitzung nicht gespeichert werden.',
      );
    }
    void this.watchMembership(room.code);
  }

  protected async loadCharacter(code: string): Promise<void> {
    const version = ++this.characterVersion;
    this.character.set(null);
    this.characterForm.reset();
    this.characterEditing.set(false);
    this.characterSaving.set(false);
    this.characterError.set('');
    this.characterLoading.set(true);
    try {
      const character = await this.characters.load(code);
      if (this.destroyed || version !== this.characterVersion) return;
      this.character.set(character);
      if (character) this.characterForm.patchValue(character);
    } catch (error) {
      if (this.destroyed || version !== this.characterVersion) return;
      console.error('Charakter konnte nicht geladen werden:', error);
      this.characterError.set('Der Charakter konnte nicht geladen werden. Bitte versuche es erneut.');
    } finally {
      if (!this.destroyed && version === this.characterVersion) this.characterLoading.set(false);
    }
  }

  protected editCharacter(): void {
    const character = this.character();
    if (character) this.characterForm.patchValue(character);
    else this.characterForm.reset();
    this.characterError.set('');
    this.characterEditing.set(true);
  }

  protected async saveCharacter(): Promise<void> {
    const room = this.room();
    if (!room || room.role !== 'player' || this.characterSaving()) return;
    const values = this.characterForm.getRawValue();
    if (this.characterForm.invalid || !values.name.trim()) {
      this.characterError.set('Bitte prüfe Name, Volk, Klasse und die Wertebereiche.');
      return;
    }
    if (values.hpCurrent !== null && values.hpMax !== null && values.hpCurrent > values.hpMax) {
      this.characterError.set('Die aktuellen Lebenspunkte dürfen die maximalen nicht überschreiten.');
      return;
    }
    const version = this.characterVersion;
    const character = values;
    character.name = character.name.trim();
    this.characterSaving.set(true);
    this.characterError.set('');
    try {
      await this.characters.save(room.code, character);
      if (this.destroyed || version !== this.characterVersion) return;
      this.character.set({ ...character, level: this.character()?.level ?? 1 });
    } catch (error) {
      if (this.destroyed || version !== this.characterVersion) return;
      console.error('Charakter konnte nicht gespeichert werden:', error);
      this.characterError.set('Der Charakter konnte nicht gespeichert werden. Bitte versuche es erneut.');
    } finally {
      if (!this.destroyed && version === this.characterVersion) this.characterSaving.set(false);
    }
  }

  protected async watchMembership(code: string): Promise<void> {
    const version = ++this.watchVersion;
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.stopPresence();
    this.membershipConnection.set('connecting');
    this.membershipError.set('');
    this.presenceError.set('');
    let active = false;
    let connected = false;
    const startIfReady = () => {
      if (active && connected && !this.presenceError()) void this.startPresence(code);
    };
    try {
      const stop = await this.participantsService.watchMembership(code, {
        onActive: () => {
          if (this.destroyed || version !== this.watchVersion) return;
          active = true;
          this.membershipError.set('');
          startIfReady();
        },
        onRemoved: () => {
          if (this.destroyed || version !== this.watchVersion) return;
          this.watchVersion++;
          this.stopWatching?.();
          this.stopWatching = undefined;
          this.stopPresence();
          this.stopLevelWatch();
          this.room.set(null);
          this.characterVersion++;
          this.character.set(null);
          this.characterForm.reset();
          this.characterLoading.set(false);
          this.characterSaving.set(false);
          this.characterEditing.set(false);
          this.characterError.set('');
          this.groups.update((groups) => groups.filter((group) => group.code !== code));
          this.joining.set(true);
          this.error.set(
            'Du wurdest aus dem Spielraum entfernt. Du kannst mit dem Raumcode erneut beitreten.',
          );
        },
        onConnection: (status) => {
          if (this.destroyed || version !== this.watchVersion) return;
          this.membershipConnection.set(status);
          connected = status === 'connected';
          if (connected) startIfReady();
          else this.stopPresence();
        },
        onError: (error) => {
          if (this.destroyed || version !== this.watchVersion) return;
          active = false;
          this.stopPresence();
          console.error('Mitgliedschaft konnte nicht geprüft werden:', error);
          this.membershipError.set('Deine Mitgliedschaft konnte nicht überprüft werden.');
        },
      });
      if (this.destroyed || version !== this.watchVersion) stop();
      else this.stopWatching = stop;
    } catch (error) {
      if (this.destroyed || version !== this.watchVersion) return;
      console.error('Mitgliedschaft konnte nicht verbunden werden:', error);
      this.membershipConnection.set('disconnected');
      this.membershipError.set('Deine Mitgliedschaft konnte nicht überprüft werden.');
    }
  }

  private stopPresence(): void {
    this.presenceVersion++;
    this.presencePending = false;
    this.stopPresenceWatching?.();
    this.stopPresenceWatching = undefined;
    this.presenceConnection.set('connecting');
  }

  private async startPresence(code: string): Promise<void> {
    if (this.presencePending || this.stopPresenceWatching) return;
    const version = ++this.presenceVersion;
    this.presencePending = true;
    try {
      const stop = await this.participantsService.trackPresence(code, {
        onConnection: (status) => {
          if (!this.destroyed && version === this.presenceVersion)
            this.presenceConnection.set(status);
        },
        onError: (error) => {
          if (this.destroyed || version !== this.presenceVersion) return;
          console.error('Online-Status konnte nicht gemeldet werden:', error);
          this.presenceError.set('Dein Online-Status konnte nicht gemeldet werden.');
          this.stopPresence();
        },
      });
      if (this.destroyed || version !== this.presenceVersion) stop();
      else {
        this.presencePending = false;
        this.stopPresenceWatching = stop;
      }
    } catch (error) {
      if (this.destroyed || version !== this.presenceVersion) return;
      console.error('Online-Status konnte nicht verbunden werden:', error);
      this.presencePending = false;
      this.presenceError.set('Dein Online-Status konnte nicht gemeldet werden.');
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.characterVersion++;
    this.watchVersion++;
    this.stopWatching?.();
    this.stopLevelWatch();
    this.stopPresence();
  }

  private stopLevelWatch(): void {
    this.levelWatchVersion++;
    this.stopLevelWatching?.();
    this.stopLevelWatching = undefined;
  }

  // Die Spielleitung kann die Stufe ändern; Änderungen kommen über die Welt-Echtzeitverbindung.
  private async watchLevel(code: string): Promise<void> {
    this.stopLevelWatch();
    const version = this.levelWatchVersion;
    const isCurrent = () => !this.destroyed && version === this.levelWatchVersion;
    try {
      const world = await this.worlds.load(code);
      if (!isCurrent()) return;
      const stop = await this.worlds.watch(world.roomId, {
        onChange: () => void this.refreshLevel(code, isCurrent),
        onConnection: () => {},
      });
      if (isCurrent()) this.stopLevelWatching = stop;
      else stop();
    } catch (error) {
      if (isCurrent()) console.error('Stufenänderungen konnten nicht verfolgt werden:', error);
    }
  }

  private async refreshLevel(code: string, isCurrent: () => boolean): Promise<void> {
    try {
      const fresh = await this.characters.load(code);
      if (!isCurrent() || !fresh) return;
      this.character.update((current) =>
        current && current.level !== fresh.level ? { ...current, level: fresh.level } : current,
      );
    } catch (error) {
      if (isCurrent()) console.error('Stufe konnte nicht aktualisiert werden:', error);
    }
  }
}
