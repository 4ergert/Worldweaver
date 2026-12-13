import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth/auth.service';
import { CampaignFinaleService } from '../../core/campaign/campaign-finale.service';
import { DiceRollService } from '../../core/gameplay/dice-roll.service';
import { ForestForkService } from '../../core/campaign/forest-fork.service';
import { GlowMushroomsService } from '../../core/campaign/glow-mushrooms.service';
import { forestWaypointList } from '../../core/world/forest-waypoints';
import { GameRoomService } from '../../core/rooms/game-room.service';
import { MapTokensService } from '../../core/world/map-tokens.service';
import { NpcTokensService } from '../../core/world/npc-tokens.service';
import { OwlBridgeService } from '../../core/campaign/owl-bridge.service';
import { MembershipObserver, ParticipantsService } from '../../core/rooms/participants.service';
import { WorldService } from '../../core/world/world.service';
import { WorldDisplay } from './world-display';

describe('Weltkarte', () => {
  const auth = {
    ready: signal(true),
    user: signal<{ id: string } | null>({ id: 'user-1' }),
    initializationError: signal(''),
  };
  const rooms = { listRooms: vi.fn(), selectedWorldRoom: vi.fn(), rememberRoom: vi.fn() };
  const participants = { watchMembership: vi.fn() };
  const worlds = { load: vi.fn(), watch: vi.fn() };
  const tokens = { load: vi.fn(), watch: vi.fn(), move: vi.fn() };
  const npcs = { load: vi.fn(), watch: vi.fn(), move: vi.fn() };
  const fork = { load: vi.fn(), watch: vi.fn(), select: vi.fn() };
  const bridge = { load: vi.fn(), watch: vi.fn() };
  const mushrooms = { load: vi.fn(), watch: vi.fn(), setCollected: vi.fn() };
  const finale = { load: vi.fn(), watch: vi.fn(), setVisible: vi.fn() };
  const dice = { load: vi.fn(), watch: vi.fn(), roll: vi.fn() };
  const firstRoom = { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' };
  const firstWorld = {
    roomId: 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f',
    name: 'Nebelreich',
    description: 'Nebel und Ruinen',
    startLocation: 'Die kleine Taverne',
    campaignScene: 'tavern',
    sharedMapView: 'detail',
    sharedMapViewVersion: '1c2796b3-7168-4daf-a832-7cf8e8d9ea1b',
    revealedWaypoints: forestWaypointList.map((waypoint) => waypoint.id),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    auth.ready.set(true);
    auth.user.set({ id: 'user-1' });
    auth.initializationError.set('');
    rooms.listRooms.mockImplementation(async (role: string) =>
      role === 'player' ? [firstRoom] : [],
    );
    rooms.selectedWorldRoom.mockImplementation((groups: unknown[]) => groups[0] ?? null);
    worlds.load.mockResolvedValue(firstWorld);
    tokens.load.mockResolvedValue([]);
    npcs.load.mockResolvedValue([]);
    npcs.watch.mockResolvedValue(() => {});
    fork.load.mockResolvedValue({ selectedPath: null, hints: [] });
    fork.watch.mockResolvedValue(() => {});
    bridge.load.mockResolvedValue({ riddle: null, hint: null, open: false });
    bridge.watch.mockResolvedValue(() => {});
    mushrooms.load.mockResolvedValue([
      { id: 1, visible: true, collected: false },
      { id: 2, visible: true, collected: false },
    ]);
    mushrooms.watch.mockResolvedValue(() => {});
    finale.load.mockResolvedValue({ text: null });
    finale.watch.mockResolvedValue(() => {});
    dice.load.mockResolvedValue({ roomId: firstWorld.roomId, roll: null });
    dice.watch.mockImplementation(async (_id: string, observer: { onConnection(status: string): void }) => {
      observer.onConnection('connected');
      return () => {};
    });
    tokens.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      observer.onChange();
      return () => {};
    });
    worlds.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        observer.onConnection('connected');
        return () => {};
      },
    );
    participants.watchMembership.mockImplementation(
      async (_code: string, observer: MembershipObserver) => {
        observer.onConnection('connected');
        observer.onActive();
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [WorldDisplay],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: GameRoomService, useValue: rooms },
        { provide: ParticipantsService, useValue: participants },
        { provide: WorldService, useValue: worlds },
        { provide: MapTokensService, useValue: tokens },
        { provide: NpcTokensService, useValue: npcs },
        { provide: ForestForkService, useValue: fork },
        { provide: OwlBridgeService, useValue: bridge },
        { provide: GlowMushroomsService, useValue: mushrooms },
        { provide: CampaignFinaleService, useValue: finale },
        { provide: DiceRollService, useValue: dice },
      ],
    });
  });

  it('zeigt den Gruppenwurf auf beiden Kartenansichten', async () => {
    dice.load.mockResolvedValue({
      roomId: firstWorld.roomId,
      roll: { id: '1c2796b3-7168-4daf-a832-7cf8e8d9ea01', playerName: 'Ada', sides: 20, value: 17 },
    });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-dice-roller')?.textContent).toContain('Ada · W20: 17');
    });
    expect(fixture.nativeElement.querySelector('app-dice-roller .chip')).toBeNull();
    fixture.nativeElement.querySelector('.scene-map-toggle').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-dice-roller')?.textContent).toContain('Ada · W20: 17');
  });

  it('zeigt eingebettet nur die Karte der angegebenen Gruppe', async () => {
    rooms.listRooms.mockImplementation(async (role: string) =>
      role === 'player'
        ? [firstRoom, { ...firstRoom, code: 'F1E2D3C4B5', name: 'Magier' }]
        : [],
    );
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(worlds.load).toHaveBeenCalledWith('F1E2D3C4B5');
    });
    expect(worlds.load).not.toHaveBeenCalledWith('A1B2C3D4E5');
    expect(fixture.nativeElement.querySelector('#world-group')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-dice-roller')).toBeNull();
  });

  it('zeigt eingebettet die Karte im Rahmen mit Ortsplakette und Umschalter, ohne Beschreibungstexte', async () => {
    worlds.load.mockResolvedValue({ ...firstWorld, campaignScene: 'forest_fork', sharedMapView: 'region' });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-map-frame')).not.toBeNull();
    });
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.place')?.textContent).toContain('Weggabelung');
    expect(element.querySelector('.description')).toBeNull();
    expect(element.querySelector('h2')).toBeNull();
    expect(element.querySelector('.waypoints')).toBeNull();
    expect(element.querySelector('app-map-frame .map-marker')).not.toBeNull();

    const [forest, scene] = Array.from(element.querySelectorAll<HTMLButtonElement>('.segments button'));
    expect(forest.getAttribute('aria-pressed')).toBe('true');
    scene.click();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('app-token-map app-map-frame')).not.toBeNull();
    });
    expect(element.querySelector('app-token-map .segments')).not.toBeNull();
    const pressed = Array.from(element.querySelectorAll<HTMLButtonElement>('.segments button')).map((button) =>
      button.getAttribute('aria-pressed'),
    );
    expect(pressed).toEqual(['false', 'true']);
  });

  it('verdeckt auch auf dem DM-Tablet unentdeckte Orte und aktualisiert den Nebel live', async () => {
    let update: (() => void) | undefined;
    rooms.listRooms.mockImplementation(async (role: string) =>
      role === 'dm' ? [{ ...firstRoom, role: 'dm' }] : [],
    );
    worlds.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      update = observer.onChange;
      return () => {};
    });
    worlds.load.mockResolvedValue({
      ...firstWorld,
      campaignScene: 'forest_edge',
      sharedMapView: 'region',
      revealedWaypoints: ['tavern'],
    });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.forest-fog')).not.toBeNull();
    });
    expect(fixture.nativeElement.querySelectorAll('.forest-fog ellipse')).toHaveLength(6);
    expect(fixture.nativeElement.querySelector('.forest-fog ellipse[cx="15.4"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.forest-fog ellipse[cx="24"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.map-marker')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.waypoints li')[1].textContent).toContain(
      'Unentdeckt',
    );
    worlds.load.mockResolvedValue({
      ...firstWorld,
      campaignScene: 'forest_edge',
      sharedMapView: 'region',
      revealedWaypoints: ['tavern', 'forest_edge'],
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.forest-fog ellipse')).toHaveLength(5);
    });
    expect(fixture.nativeElement.querySelector('.forest-fog ellipse[cx="24"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.map-marker')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.waypoints li')[1].textContent).toContain(
      'Spuren am Waldrand',
    );
    expect(fixture.nativeElement.querySelectorAll('.waypoints li')[2].textContent).toContain(
      'Unentdeckt',
    );
    worlds.load.mockResolvedValue({
      ...firstWorld,
      campaignScene: 'forest_edge',
      sharedMapView: 'region',
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.forest-fog ellipse')).toHaveLength(0);
    });
    worlds.load.mockResolvedValue({
      ...firstWorld,
      campaignScene: 'forest_edge',
      sharedMapView: 'region',
      revealedWaypoints: ['tavern'],
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.forest-fog ellipse[cx="24"]')).not.toBeNull();
    });
    expect(fixture.nativeElement.querySelector('.map-marker')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.waypoints li')[1].textContent).toContain(
      'Unentdeckt',
    );
    worlds.load.mockResolvedValue({
      ...firstWorld,
      campaignScene: 'tavern',
      sharedMapView: 'region',
      revealedWaypoints: [],
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.forest-fog ellipse')).toHaveLength(7);
    });
    expect(fixture.nativeElement.querySelector('.map-marker')).toBeNull();
  });

  it('übernimmt beim Gruppenwechsel nur die Freigaben der neuen Gruppe', async () => {
    const secondRoom = { ...firstRoom, code: 'F1E2D3C4B5', name: 'Andere Gruppe' };
    const updates: Array<() => void> = [];
    rooms.listRooms.mockImplementation(async (role: string) =>
      role === 'player' ? [firstRoom, secondRoom] : [],
    );
    worlds.load.mockImplementation(async (code: string) =>
      code === firstRoom.code
        ? { ...firstWorld, sharedMapView: 'region', revealedWaypoints: ['tavern', 'forest_edge'] }
        : {
            ...firstWorld,
            roomId: 'other-room',
            sharedMapView: 'region',
            revealedWaypoints: ['tavern'],
          },
    );
    worlds.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      updates.push(observer.onChange);
      return () => {};
    });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.forest-fog ellipse')).toHaveLength(5);
    });
    const select = fixture.nativeElement.querySelector('#world-group') as HTMLSelectElement;
    select.value = secondRoom.code;
    select.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.forest-fog ellipse')).toHaveLength(6);
    });
    updates[0]?.();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.forest-fog ellipse')).toHaveLength(6);
  });

  it('synchronisiert die gemeinsame Ansicht und erlaubt eine lokale Abweichung', async () => {
    let update: (() => void) | undefined;
    worlds.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      update = observer.onChange;
      return () => {};
    });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.scene-map-toggle')).not.toBeNull();
    });
    fixture.nativeElement.querySelector('.scene-map-toggle').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.forest-map')).not.toBeNull();

    worlds.load.mockResolvedValue({ ...firstWorld, description: 'Andere Beschreibung' });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Andere Beschreibung');
    });
    expect(fixture.nativeElement.querySelector('.forest-map')).not.toBeNull();

    worlds.load.mockResolvedValue({
      ...firstWorld,
      sharedMapView: 'detail',
      sharedMapViewVersion: 'ed8c4144-dfa6-4e51-9079-f6969aebea97',
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.forest-map')).toBeNull();
    });

    worlds.load.mockResolvedValue({
      ...firstWorld,
      sharedMapView: 'region',
      sharedMapViewVersion: 'cdfe5955-d366-4788-a8bc-a738701f8e12',
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.forest-map')).not.toBeNull();
    });
    expect(fixture.nativeElement.textContent).toContain('Gemeinsame Ansicht: Waldübersicht');
  });

  it('stellt die gespeicherte gemeinsame Ansicht beim Laden wieder her', async () => {
    worlds.load.mockResolvedValue({ ...firstWorld, sharedMapView: 'region' });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.forest-map')).not.toBeNull();
    });
  });

  it('übernimmt die gemeinsame Ansicht erneut nach Verbindungsabbruch und Szenenwechsel', async () => {
    let update: (() => void) | undefined;
    let connection: ((status: string) => void) | undefined;
    worlds.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        connection = observer.onConnection;
        connection('connected');
        return () => {};
      },
    );
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.scene-map-toggle')).not.toBeNull();
    });
    fixture.nativeElement.querySelector('.scene-map-toggle').click();
    connection?.('disconnected');
    connection?.('connected');
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.forest-map')).toBeNull();
    });

    worlds.load.mockResolvedValue({
      ...firstWorld,
      sharedMapView: 'region',
      sharedMapViewVersion: 'cdfe5955-d366-4788-a8bc-a738701f8e12',
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.forest-map')).not.toBeNull();
    });
    worlds.load.mockResolvedValue({
      ...firstWorld,
      campaignScene: 'forest_edge',
      sharedMapView: 'region',
      sharedMapViewVersion: 'cdfe5955-d366-4788-a8bc-a738701f8e12',
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Aktueller Ort: Waldrand');
    });
    expect(fixture.nativeElement.querySelector('.forest-map')).not.toBeNull();
  });

  it('zeigt Gruppenmitgliedern die gespeicherte Welt und aktualisiert nach Änderungen', async () => {
    let update: (() => void) | undefined;
    worlds.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Nebelreich');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nebelreich');
    expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    expect(fixture.nativeElement.textContent).toContain('Die kleine Taverne');
    worlds.load.mockResolvedValue({ ...firstWorld, description: 'Ein neuer Morgen' });
    update?.();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Ein neuer Morgen');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ein neuer Morgen');
  });

  it('zeigt die Waldkarte und bewegt den Marker mit dem gespeicherten Gruppenort', async () => {
    let update: (() => void) | undefined;
    worlds.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      update = observer.onChange;
      return () => {};
    });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.map img')).not.toBeNull();
    });
    worlds.load.mockResolvedValue({ ...firstWorld, campaignScene: 'forest_edge' });
    update?.();
    await fixture.whenStable();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Aktueller Ort: Waldrand');
    });
    expect(fixture.nativeElement.querySelector('img[src="maps/taverne-2-5d.png"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('img[src="maps/waldrand-2-5d.png"]')).not.toBeNull();
    fixture.nativeElement.querySelector('.scene-map-toggle').click();
    fixture.detectChanges();
    const mapImage = fixture.nativeElement.querySelector('.forest-map img') as HTMLImageElement;
    expect(mapImage.getAttribute('src')).toBe('maps/duesterwald-2-5d.png');
    expect(fixture.nativeElement.querySelectorAll('.waypoints li')).toHaveLength(7);
    expect(
      fixture.nativeElement.querySelector('.waypoints [aria-current="location"]').textContent,
    ).toContain('Spuren am Waldrand');
    let marker = fixture.nativeElement.querySelector('.map-marker') as HTMLElement;
    expect(marker.getAttribute('aria-label')).toBe('Aktueller Standort: Waldrand');
    expect(marker.style.left).toBe('24%');

    worlds.load.mockResolvedValue({ ...firstWorld, campaignScene: 'baba_yaga_hut' });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('img[src="maps/baba-jaga-huette-2-5d.png"]'),
      ).not.toBeNull();
    });
    expect(fixture.nativeElement.querySelector('.forest-map img')).toBeNull();
    fixture.nativeElement.querySelector('.scene-map-toggle').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      marker = fixture.nativeElement.querySelector('.map-marker') as HTMLElement;
      expect(marker.getAttribute('aria-label')).toBe('Aktueller Standort: Baba Jagas Hütte');
    });
    expect(marker.style.left).toBe('78.1%');
  });

  it('zeigt die Hütteninnenkarte bei direktem Einstieg und lässt zur Waldkarte wechseln', async () => {
    worlds.load.mockResolvedValue({ ...firstWorld, campaignScene: 'baba_yaga_hut' });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('img[src="maps/baba-jaga-huette-2-5d.png"]'),
      ).not.toBeNull();
    });
    const hutImage = fixture.nativeElement.querySelector(
      'img[src="maps/baba-jaga-huette-2-5d.png"]',
    ) as HTMLImageElement;
    expect(hutImage.getAttribute('src')).toBe('maps/baba-jaga-huette-2-5d.png');
    expect(fixture.nativeElement.textContent).not.toContain('Leni ist unverletzt');
    fixture.nativeElement.querySelector('.scene-map-toggle').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.forest-map img')).not.toBeNull();
    });
    expect(fixture.nativeElement.querySelector('.map-marker')?.getAttribute('aria-label')).toBe(
      'Aktueller Standort: Baba Jagas Hütte',
    );
  });

  it.each([
    ['tavern', '15.4%', '80.5%'],
    ['forest_edge', '24%', '55.7%'],
    ['forest_encounter', '39%', '44%'],
    ['forest_fork', '55.3%', '52.7%'],
    ['owl_bridge', '65.1%', '39.8%'],
    ['baba_yaga_hut', '78.1%', '25.4%'],
    ['glow_mushrooms', '92.1%', '15.1%'],
    ['campaign_ending', '15.4%', '80.5%'],
  ] as const)('zeigt den Wegpunkt %s an der passenden Kartenposition', async (scene, x, y) => {
    worlds.load.mockResolvedValue({ ...firstWorld, campaignScene: scene });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.scene-map-toggle')).not.toBeNull();
    });
    fixture.nativeElement.querySelector('.scene-map-toggle').click();
    fixture.detectChanges();
    const marker = fixture.nativeElement.querySelector('.map-marker') as HTMLElement;
    expect(marker.style.left).toBe(x);
    expect(marker.style.top).toBe(y);
  });

  it.each([
    ['forest_edge', 'Waldrand', 'maps/waldrand-2-5d.png'],
    ['forest_encounter', 'Düsterwald', 'maps/waldkampf-2-5d.png'],
    ['forest_fork', 'Weggabelung', 'maps/weggabelung-2-5d.png'],
    ['owl_bridge', 'Steinbrücke', 'maps/steinbruecke-2-5d.png'],
    ['glow_mushrooms', 'Glühpilzlichtung', 'maps/gluehpilze-2-5d.png'],
  ] as const)(
    'zeigt für %s die Szenenkarte und ermöglicht den Wechsel zur Waldübersicht',
    async (scene, location, image) => {
      worlds.load.mockResolvedValue({ ...firstWorld, campaignScene: scene });
      const fixture = TestBed.createComponent(WorldDisplay);
      fixture.detectChanges();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain(`Aktueller Ort: ${location}`);
        expect(fixture.nativeElement.querySelector(`img[src="${image}"]`)).not.toBeNull();
      });
      expect(fixture.nativeElement.textContent).not.toContain('Was bin ich?');
      expect(tokens.load).toHaveBeenCalledWith(firstWorld.roomId, scene);
      fixture.nativeElement.querySelector('.scene-map-toggle').click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.map-marker')?.getAttribute('aria-label')).toBe(
        `Aktueller Standort: ${location}`,
      );
      fixture.nativeElement.querySelector('.scene-map-toggle').click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector(`img[src="${image}"]`)).not.toBeNull();
    },
  );

  it('zeigt den Abschluss erst nach Freigabe und auch auf der Waldübersicht', async () => {
    let update: (() => void) | undefined;
    finale.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    worlds.load.mockResolvedValue({ ...firstWorld, campaignScene: 'campaign_ending' });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Aktueller Ort: Die kleine Taverne');
      expect(finale.load).toHaveBeenCalledWith(firstRoom.code);
    });
    expect(fixture.nativeElement.querySelector('.finale')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Mara und Leni sind wieder vereint');
    expect(fixture.nativeElement.textContent).not.toContain('Was bin ich?');
    finale.load.mockResolvedValue({ text: 'Ein ruhiger Abend in der Taverne.' });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.finale')?.textContent)
        .toContain('Ein ruhiger Abend in der Taverne.');
    });
    fixture.nativeElement.querySelector('.scene-map-toggle').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.forest-map img')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.finale')?.textContent)
      .toContain('Ein ruhiger Abend in der Taverne.');
  });

  it('entfernt die Weltdaten bei Entzug der Mitgliedschaft', async () => {
    let membership: MembershipObserver | undefined;
    const stop = vi.fn();
    participants.watchMembership.mockImplementation(
      async (_code: string, observer: MembershipObserver) => {
        membership = observer;
        observer.onConnection('connected');
        observer.onActive();
        return stop;
      },
    );
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    membership?.onRemoved();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Nebel und Ruinen');
    expect(fixture.nativeElement.textContent).toContain('nicht mehr Mitglied');
    expect(stop).toHaveBeenCalledOnce();
  });

  it('verwirft Weltdaten nach Abmeldung', async () => {
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    auth.user.set(null);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Nebel und Ruinen');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Nebel und Ruinen');
  });
});
