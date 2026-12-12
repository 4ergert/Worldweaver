import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { GameRoomService } from './core/rooms/game-room.service';
import { AuthService } from './core/auth/auth.service';
import { CharactersService } from './core/characters/characters.service';
import { InventoryService } from './core/characters/inventory.service';
import { CharacterNotesService } from './core/characters/character-notes.service';
import { DiceRollService } from './core/gameplay/dice-roll.service';
import { QuestJournalService } from './core/gameplay/quest-journal.service';
import { WorldService } from './core/world/world.service';
import { CampaignService } from './core/campaign/campaign.service';
import { NpcTokensService } from './core/world/npc-tokens.service';
import {
  MembershipObserver,
  ParticipantObserver,
  ParticipantsService,
  PresenceObserver,
} from './core/rooms/participants.service';
import { DmView } from './features/dm/dm-view';
import { CharacterView } from './features/character/character-view';

describe('Spielraum-Ansichten', () => {
  function openTab(harness: RouterTestingHarness, id: string): void {
    harness.routeNativeElement?.querySelector<HTMLButtonElement>(`#tab-${id}`)?.click();
    harness.detectChanges();
  }
  const emptyStats = {
    hpCurrent: null, hpMax: null, strength: null, dexterity: null,
    constitution: null, intelligence: null, wisdom: null, charisma: null,
  };
  const rooms = {
    listRooms: vi.fn(),
    selectedRoom: vi.fn(),
    rememberRoom: vi.fn(),
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
  };
  const participants = {
    watch: vi.fn(),
    watchMembership: vi.fn(),
    remove: vi.fn(),
    watchPresence: vi.fn(),
    trackPresence: vi.fn(),
  };
  const worlds = { load: vi.fn(), save: vi.fn(), watch: vi.fn() };
  const campaign = { load: vi.fn(), move: vi.fn() };
  const npcs = { load: vi.fn(), watch: vi.fn(), setVisible: vi.fn() };
  const characters = { load: vi.fn(), save: vi.fn(), loadForDm: vi.fn() };
  const inventory = { load: vi.fn(), watch: vi.fn(), save: vi.fn(), remove: vi.fn() };
  const notes = { load: vi.fn(), save: vi.fn() };
  const dice = { load: vi.fn(), watch: vi.fn(), roll: vi.fn() };
  const quests = { load: vi.fn(), watch: vi.fn(), save: vi.fn(), remove: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    rooms.listRooms.mockResolvedValue([]);
    rooms.selectedRoom.mockImplementation((_role: string, values: unknown[]) => values[0] ?? null);
    worlds.load.mockResolvedValue({
      roomId: 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f',
      name: 'Neue Welt',
      description: '',
      startLocation: 'Die kleine Taverne',
      campaignScene: 'tavern',
      sharedMapView: 'detail',
      sharedMapViewVersion: '1c2796b3-7168-4daf-a832-7cf8e8d9ea1b',
      revealedWaypoints: ['tavern'],
    });
    worlds.watch.mockResolvedValue(() => {});
    campaign.load.mockResolvedValue({ scene: 'tavern', notes: 'Mara bittet um Hilfe.' });
    npcs.load.mockResolvedValue([]);
    npcs.watch.mockResolvedValue(() => {});
    characters.load.mockResolvedValue(null);
    characters.save.mockResolvedValue(undefined);
    characters.loadForDm.mockResolvedValue([]);
    inventory.load.mockResolvedValue({ roomId: 'room-1', items: [] });
    inventory.watch.mockResolvedValue(() => {});
    notes.load.mockResolvedValue({ text: '', version: '1c2796b3-7168-4daf-a832-7cf8e8d9ea1b' });
    dice.load.mockResolvedValue({ roomId: 'room-1', roll: null });
    quests.load.mockResolvedValue({ roomId: 'room-1', quests: [] });
    quests.watch.mockResolvedValue(() => {});
    dice.watch.mockImplementation(async (_id: string, observer: { onConnection(status: string): void }) => {
      observer.onConnection('connected');
      return () => {};
    });
    participants.watch.mockImplementation(async (_code: string, observer: ParticipantObserver) => {
      observer.onConnection('connected');
      observer.onParticipants([]);
      return () => {};
    });
    participants.watchMembership.mockImplementation(
      async (_code: string, observer: MembershipObserver) => {
        observer.onConnection('connected');
        observer.onActive();
        return () => {};
      },
    );
    participants.watchPresence.mockImplementation(
      async (_code: string, observer: PresenceObserver) => {
        observer.onPlayers([]);
        observer.onConnection('connected');
        return () => {};
      },
    );
    participants.trackPresence.mockImplementation(
      async (_code: string, observer: PresenceObserver) => {
        observer.onConnection('connected');
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: {
            ready: signal(true),
            user: signal({ id: 'user-1', is_anonymous: false }),
            initializationError: signal(''),
          },
        },
        { provide: GameRoomService, useValue: rooms },
        { provide: ParticipantsService, useValue: participants },
        { provide: WorldService, useValue: worlds },
        { provide: CampaignService, useValue: campaign },
        { provide: NpcTokensService, useValue: npcs },
        { provide: CharactersService, useValue: characters },
        { provide: InventoryService, useValue: inventory },
        { provide: CharacterNotesService, useValue: notes },
        { provide: DiceRollService, useValue: dice },
        { provide: QuestJournalService, useValue: quests },
      ],
    });
  });

  it('zeigt den Code nach der Raumerstellung an', async () => {
    rooms.createRoom.mockResolvedValue({ code: 'A1B2C3D4E5', role: 'dm', name: 'Helden' });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    await harness.fixture.whenStable();
    harness.detectChanges();

    const name = harness.routeNativeElement?.querySelector<HTMLInputElement>('#group-name');
    if (!name) throw new Error('Gruppenname fehlt');
    name.value = 'Helden';
    name.dispatchEvent(new Event('input'));
    harness.routeNativeElement
      ?.querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(rooms.createRoom).toHaveBeenCalledOnce();
    expect(harness.routeNativeElement?.textContent).toContain('A1B2C3D4E5');
    expect(harness.routeNativeElement?.textContent).toContain('Noch keine Mitspieler');
  });

  it('zeigt den Gruppenwurf in der Spielleitung und im Charakterbereich', async () => {
    rooms.listRooms.mockImplementation(async (role: string) => role === 'dm'
      ? [{ code: 'A1B2C3D4E5', role: 'dm', name: 'Helden' }]
      : [{ code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' }]);
    dice.load.mockResolvedValue({
      roomId: 'room-1',
      roll: { id: '1c2796b3-7168-4daf-a832-7cf8e8d9ea01', playerName: 'Ada', sides: 20, value: 17 },
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-dice-roller')?.textContent)
      .toContain('Ada · W20: 17');
    expect(harness.routeNativeElement?.querySelector('app-dice-roller .chip')).toBeNull();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    openTab(harness, 'dice');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-dice-roller')?.textContent)
      .toContain('Ada · W20: 17');
    expect(harness.routeNativeElement?.querySelector('app-dice-roller .chip')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('app-dice-roller app-d20-die')).not.toBeNull();
  });

  it('aktualisiert die Teilnehmerliste und beendet das Abo beim Verlassen', async () => {
    let observer: ParticipantObserver | undefined;
    const stop = vi.fn();
    rooms.listRooms.mockResolvedValue([{ code: 'A1B2C3D4E5', role: 'dm', name: 'Helden' }]);
    participants.watch.mockImplementation(async (_code: string, value: ParticipantObserver) => {
      observer = value;
      return stop;
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    await harness.fixture.whenStable();
    observer?.onConnection('connected');
    observer?.onParticipants([{ id: 'player-1', name: 'Ada' }]);
    harness.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Ada');
    expect(harness.routeNativeElement?.textContent).toContain('Echtzeit-Verbindung aktiv');
    observer?.onConnection('disconnected');
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Liste kann veraltet sein');
    await harness.navigateByUrl('/charakter', CharacterView);
    expect(stop).toHaveBeenCalledOnce();
  });

  it('zeigt Online, Offline und unbekannten Status in der Teilnehmerliste', async () => {
    let presence: PresenceObserver | undefined;
    rooms.listRooms.mockResolvedValue([{ code: 'A1B2C3D4E5', role: 'dm', name: 'Helden' }]);
    participants.watch.mockImplementation(async (_code: string, observer: ParticipantObserver) => {
      observer.onParticipants([
        { id: 'player-1', name: 'Ada' },
        { id: 'player-2', name: 'Bela' },
      ]);
      return () => {};
    });
    participants.watchPresence.mockImplementation(
      async (_code: string, observer: PresenceObserver) => {
        presence = observer;
        return () => {};
      },
    );
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    await harness.fixture.whenStable();
    presence?.onPlayers(['player-1']);
    presence?.onConnection('connected');
    harness.detectChanges();
    let players = harness.routeNativeElement?.querySelectorAll('li');
    expect(players?.[0].textContent).toContain('Online');
    expect(players?.[1].textContent).toContain('Offline');
    presence?.onConnection('disconnected');
    harness.detectChanges();
    players = harness.routeNativeElement?.querySelectorAll('li');
    expect(players?.[0].textContent).toContain('Status unbekannt');
    expect(players?.[1].textContent).toContain('Status unbekannt');
  });

  it('entfernt Spieler erst nach Bestätigung und lädt die Liste erneut', async () => {
    rooms.listRooms.mockResolvedValue([{ code: 'A1B2C3D4E5', role: 'dm', name: 'Helden' }]);
    participants.watch.mockImplementation(async (_code: string, observer: ParticipantObserver) => {
      observer.onConnection('connected');
      observer.onParticipants([{ id: 'player-1', name: 'Ada' }]);
      return () => {};
    });
    participants.remove.mockResolvedValue(undefined);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const element = harness.routeNativeElement;
    element?.querySelector<HTMLButtonElement>('[aria-label="Ada entfernen"]')?.click();
    harness.detectChanges();
    expect(participants.remove).not.toHaveBeenCalled();
    const confirmation = Array.from(element?.querySelectorAll('button') ?? []).find((button) =>
      button.textContent?.includes('Ja, entfernen'),
    );
    if (!confirmation) throw new Error('Bestätigung fehlt');
    confirmation.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(participants.remove).toHaveBeenCalledWith('A1B2C3D4E5', 'player-1');
    expect(participants.watch).toHaveBeenCalledTimes(2);
  });

  it('zeigt entfernten Spielern den Beitritt erneut an', async () => {
    let observer: MembershipObserver | undefined;
    const stop = vi.fn();
    rooms.listRooms.mockResolvedValue([
      {
        code: 'A1B2C3D4E5',
        role: 'player',
        name: 'Helden',
        displayName: 'Ada',
      },
    ]);

    participants.watchMembership.mockImplementation(
      async (_code: string, value: MembershipObserver) => {
        observer = value;
        return stop;
      },
    );
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    observer?.onRemoved();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain(
      'Du wurdest aus dem Spielraum entfernt',
    );
    expect(harness.routeNativeElement?.querySelector('form')).toBeTruthy();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('meldet nur aktive Spieler online und stoppt die Meldung bei Entfernung', async () => {
    let membership: MembershipObserver | undefined;
    const stopPresence = vi.fn();
    rooms.listRooms.mockResolvedValue([
      {
        code: 'A1B2C3D4E5',
        role: 'player',
        name: 'Helden',
        displayName: 'Ada',
      },
    ]);
    participants.watchMembership.mockImplementation(
      async (_code: string, observer: MembershipObserver) => {
        membership = observer;
        return () => {};
      },
    );
    participants.trackPresence.mockResolvedValue(stopPresence);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    membership?.onConnection('connected');
    expect(participants.trackPresence).not.toHaveBeenCalled();
    membership?.onActive();
    await harness.fixture.whenStable();
    expect(participants.trackPresence).toHaveBeenCalledOnce();
    membership?.onRemoved();
    expect(stopPresence).toHaveBeenCalledOnce();
  });

  it('lässt einen Spieler mit Code und Namen beitreten', async () => {
    rooms.joinRoom.mockResolvedValue({
      code: 'A1B2C3D4E5',
      role: 'player',
      name: 'Helden',
      displayName: 'Ada',
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const element = harness.routeNativeElement;
    const code = element?.querySelector<HTMLInputElement>('#room-code');
    const name = element?.querySelector<HTMLInputElement>('#player-name');
    if (!code || !name) throw new Error('Beitrittsformular fehlt');
    code.value = 'A1B2C3D4E5';
    code.dispatchEvent(new Event('input'));
    name.value = 'Ada';
    name.dispatchEvent(new Event('input'));
    element
      ?.querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(rooms.joinRoom).toHaveBeenCalledWith('A1B2C3D4E5', 'Ada');
    openTab(harness, 'menu');
    expect(element?.textContent).toContain('Ada');
    expect(element?.textContent).toContain('A1B2C3D4E5');
  });

  it('erklärt den Beitrittsfehler bei geteilter DM-Sitzung', async () => {
    rooms.joinRoom.mockRejectedValue({
      code: 'P0001',
      message: 'The DM cannot join their own room as a player',
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/charakter', CharacterView);
      await harness.fixture.whenStable();
      harness.detectChanges();
      const element = harness.routeNativeElement;
      const code = element?.querySelector<HTMLInputElement>('#room-code');
      const name = element?.querySelector<HTMLInputElement>('#player-name');
      if (!code || !name) throw new Error('Beitrittsformular fehlt');
      code.value = 'A1B2C3D4E5';
      code.dispatchEvent(new Event('input'));
      name.value = 'Ada';
      name.dispatchEvent(new Event('input'));
      element
        ?.querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await harness.fixture.whenStable();
      harness.detectChanges();

      expect(element?.querySelector('[role="alert"]')?.textContent).toContain('privaten Fenster');
      expect(element?.querySelector('[role="alert"]')?.textContent).toContain('Spielleitung');
    } finally {
      log.mockRestore();
    }
  });

  it('wechselt die DM-Gruppe und ignoriert alte Teilnehmermeldungen', async () => {
    rooms.listRooms.mockResolvedValue([
      { code: 'A1B2C3D4E5', role: 'dm', name: 'Helden' },
      { code: 'F1E2D3C4B5', role: 'dm', name: 'Magier' },
    ]);
    const observers: ParticipantObserver[] = [];
    const stop = vi.fn();
    participants.watch.mockImplementation(async (_code: string, observer: ParticipantObserver) => {
      observers.push(observer);
      observer.onParticipants([]);
      return stop;
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const select = harness.routeNativeElement?.querySelector<HTMLSelectElement>('#dm-group');
    if (!select) throw new Error('Gruppenauswahl fehlt');
    select.value = 'F1E2D3C4B5';
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    observers[0].onParticipants([{ id: 'old', name: 'Alter Spieler' }]);
    observers[1].onParticipants([{ id: 'new', name: 'Neuer Spieler' }]);
    harness.detectChanges();
    expect(stop).toHaveBeenCalledOnce();
    expect(participants.watch).toHaveBeenLastCalledWith('F1E2D3C4B5', expect.anything());
    expect(harness.routeNativeElement?.textContent).toContain('Neuer Spieler');
    expect(harness.routeNativeElement?.textContent).not.toContain('Alter Spieler');
  });

  it('wechselt die Spielergruppe und beendet die bisherige Anwesenheit', async () => {
    rooms.listRooms.mockResolvedValue([
      { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' },
      { code: 'F1E2D3C4B5', role: 'player', name: 'Magier', displayName: 'Ada' },
    ]);
    const stopMembership = vi.fn();
    const stopPresence = vi.fn();
    participants.watchMembership.mockImplementation(
      async (_code: string, observer: MembershipObserver) => {
        observer.onConnection('connected');
        observer.onActive();
        return stopMembership;
      },
    );
    participants.trackPresence.mockResolvedValue(stopPresence);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    openTab(harness, 'menu');
    const select = harness.routeNativeElement?.querySelector<HTMLSelectElement>('#player-group');
    if (!select) throw new Error('Gruppenauswahl fehlt');
    select.value = 'F1E2D3C4B5';
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(stopMembership).toHaveBeenCalledOnce();
    expect(stopPresence).toHaveBeenCalledOnce();
    expect(participants.watchMembership).toHaveBeenLastCalledWith('F1E2D3C4B5', expect.anything());
    expect(participants.trackPresence).toHaveBeenLastCalledWith('F1E2D3C4B5', expect.anything());
    openTab(harness, 'menu');
    expect(harness.routeNativeElement?.textContent).toContain('Magier');
  });

  it('erstellt und speichert den Charakter für die gewählte Gruppe', async () => {
    rooms.listRooms.mockResolvedValue([
      { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' },
    ]);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const element = harness.routeNativeElement;
    openTab(harness, 'menu');
    const create = Array.from(element?.querySelectorAll('button') ?? [])
      .find((button) => button.textContent?.includes('Charakter erstellen'));
    create?.click();
    harness.detectChanges();
    const name = element?.querySelector<HTMLInputElement>('#character-name');
    const species = element?.querySelector<HTMLSelectElement>('#character-species');
    const characterClass = element?.querySelector<HTMLSelectElement>('#character-class');
    if (!name || !species || !characterClass) throw new Error('Charakterformular fehlt');
    name.value = '  Lira  ';
    name.dispatchEvent(new Event('input'));
    species.value = 'Gnom';
    species.dispatchEvent(new Event('change'));
    characterClass.value = 'Barde';
    characterClass.dispatchEvent(new Event('change'));
    name.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(characters.save).toHaveBeenCalledWith('A1B2C3D4E5', {
      name: 'Lira', species: 'Gnom', characterClass: 'Barde', ...emptyStats,
    });
    openTab(harness, 'character');
    expect(element?.querySelector('.header-name')?.textContent).toContain('Lira');
    expect(element?.querySelector('.header-sub')?.textContent).toContain('Gnom');
    expect(element?.querySelector('.header-sub')?.textContent).toContain('Barde');
  });

  it('aktualisiert die Stufe in Echtzeit, wenn die Spielleitung sie ändert', async () => {
    let onChange: (() => void) | undefined;
    rooms.listRooms.mockResolvedValue([
      { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' },
    ]);
    characters.load.mockResolvedValue({
      name: 'Lira', species: 'Gnom', characterClass: 'Barde', level: 1, ...emptyStats,
    });
    worlds.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      onChange = observer.onChange;
      return () => {};
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const level = () =>
      harness.routeNativeElement?.querySelector('.header-level b')?.textContent?.trim();
    expect(level()).toBe('1');
    await vi.waitFor(() => expect(onChange).toBeDefined());
    characters.load.mockResolvedValue({
      name: 'Lira', species: 'Gnom', characterClass: 'Barde', level: 2, ...emptyStats,
    });
    onChange?.();
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(level()).toBe('2');
    });
  });

  it('verwirft verspätete Charakterdaten und entfernt sie bei einem Ausschluss', async () => {
    let resolveOld: ((value: { name: string; species: string; characterClass: string }) => void) | undefined;
    let membership: MembershipObserver | undefined;
    rooms.listRooms.mockResolvedValue([
      { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' },
      { code: 'F1E2D3C4B5', role: 'player', name: 'Magier', displayName: 'Ada' },
    ]);
    characters.load.mockImplementation((code: string) => code === 'A1B2C3D4E5'
      ? new Promise((resolve) => { resolveOld = resolve; })
      : Promise.resolve({ name: 'Mira', species: 'Elf', characterClass: 'Magier', ...emptyStats }));
    participants.watchMembership.mockImplementation(async (_code: string, observer: MembershipObserver) => {
      membership = observer;
      return () => {};
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    openTab(harness, 'menu');
    const select = harness.routeNativeElement?.querySelector<HTMLSelectElement>('#player-group');
    if (!select) throw new Error('Gruppenauswahl fehlt');
    select.value = 'F1E2D3C4B5';
    select.dispatchEvent(new Event('change'));
    resolveOld?.({ name: 'Alter Charakter', species: 'Elf', characterClass: 'Magier', ...emptyStats });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Mira');
    expect(harness.routeNativeElement?.textContent).not.toContain('Alter Charakter');
    membership?.onRemoved();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).not.toContain('Mira');
  });

  it('meldet einen Speicherfehler und behält die Eingaben zur Korrektur', async () => {
    rooms.listRooms.mockResolvedValue([
      { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' },
    ]);
    characters.load.mockResolvedValue({ name: 'Lira', species: 'Gnom', characterClass: 'Barde', ...emptyStats });
    characters.save.mockRejectedValue(new Error('access denied'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/charakter', CharacterView);
      await harness.fixture.whenStable();
      harness.detectChanges();
      const element = harness.routeNativeElement;
      openTab(harness, 'menu');
      Array.from(element?.querySelectorAll('button') ?? [])
        .find((button) => button.textContent?.includes('Charakter bearbeiten'))?.click();
      harness.detectChanges();
      const name = element?.querySelector<HTMLInputElement>('#character-name');
      if (!name) throw new Error('Charakterformular fehlt');
      name.value = 'Mira';
      name.dispatchEvent(new Event('input'));
      name.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(element?.textContent).toContain('Der Charakter konnte nicht gespeichert werden');
      expect(name.value).toBe('Mira');
      openTab(harness, 'character');
      expect(element?.querySelector('.header-name')?.textContent).toContain('Lira');
    } finally {
      log.mockRestore();
    }
  });

  it('speichert optionale Werte und prüft Lebenspunkte und Attributgrenzen', async () => {
    rooms.listRooms.mockResolvedValue([
      { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' },
    ]);
    characters.load.mockResolvedValue({ name: 'Lira', species: 'Gnom', characterClass: 'Barde', ...emptyStats });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const element = harness.routeNativeElement;
    openTab(harness, 'menu');
    Array.from(element?.querySelectorAll('button') ?? [])
      .find((button) => button.textContent?.includes('Charakter bearbeiten'))?.click();
    harness.detectChanges();
    function setValue(selector: string, value: string): HTMLInputElement {
      const input = element?.querySelector<HTMLInputElement>(selector);
      if (!input) throw new Error(`Eingabe ${selector} fehlt`);
      input.value = value;
      input.dispatchEvent(new Event('input'));
      return input;
    }
    const current = setValue('#hp-current', '21');
    setValue('#hp-max', '20');
    setValue('#strength', '0');
    setValue('#dexterity', '100');
    const form = current.closest('form');
    const submit = () => form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    submit();
    harness.detectChanges();
    expect(element?.textContent).toContain('dürfen die maximalen nicht überschreiten');
    expect(characters.save).not.toHaveBeenCalled();
    setValue('#hp-current', '0');
    setValue('#strength', '101');
    submit();
    harness.detectChanges();
    expect(element?.textContent).toContain('Wertebereiche');
    expect(characters.save).not.toHaveBeenCalled();
    setValue('#strength', '1.5');
    submit();
    harness.detectChanges();
    expect(element?.textContent).toContain('Wertebereiche');
    expect(characters.save).not.toHaveBeenCalled();
    setValue('#strength', '0');
    submit();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(characters.save).toHaveBeenCalledWith('A1B2C3D4E5', {
      name: 'Lira', species: 'Gnom', characterClass: 'Barde', ...emptyStats,
      hpCurrent: 0, hpMax: 20, strength: 0, dexterity: 100,
    });
    openTab(harness, 'character');
    expect(element?.querySelector('[aria-label="Lebenspunkte"] .value')?.textContent).toContain('0 / 20');
    const attributes = element?.querySelectorAll('.attributes dd');
    expect(attributes?.[0].textContent?.trim()).toBe('0');
    expect(attributes?.[1].textContent?.trim()).toBe('100');
    expect(attributes?.[2].textContent?.trim()).toBe('–');
  });
});
