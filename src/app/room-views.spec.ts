import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { GameRoomService } from './core/game-room.service';
import { WorldService } from './core/world.service';
import { CampaignService } from './core/campaign.service';
import { NpcTokensService } from './core/npc-tokens.service';
import {
  MembershipObserver,
  ParticipantObserver,
  ParticipantsService,
  PresenceObserver,
} from './core/participants.service';
import { DmView } from './features/dm/dm-view';
import { CharacterView } from './features/character/character-view';

describe('Spielraum-Ansichten', () => {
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
        { provide: GameRoomService, useValue: rooms },
        { provide: ParticipantsService, useValue: participants },
        { provide: WorldService, useValue: worlds },
        { provide: CampaignService, useValue: campaign },
        { provide: NpcTokensService, useValue: npcs },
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
    expect(harness.routeNativeElement?.textContent).toContain('Magier');
  });
});
