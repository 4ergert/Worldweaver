import { TestBed } from '@angular/core/testing';
import { ForestForkService } from '../../../core/campaign/forest-fork.service';
import { GlowMushroomsService } from '../../../core/campaign/glow-mushrooms.service';
import { MapTokensService } from '../../../core/world/map-tokens.service';
import { NpcTokensService } from '../../../core/world/npc-tokens.service';
import { OwlBridgeService } from '../../../core/campaign/owl-bridge.service';
import { SceneZonesService } from '../../../core/scene/scene-zones.service';
import { TokenMapView } from './token-map';

describe('Figuren auf der Karte', () => {
  const zones = { tap: vi.fn() };
  const service = { load: vi.fn(), move: vi.fn(), watch: vi.fn() };
  const npcs = { load: vi.fn(), move: vi.fn(), watch: vi.fn() };
  const fork = { load: vi.fn(), watch: vi.fn(), select: vi.fn() };
  const bridge = { load: vi.fn(), watch: vi.fn() };
  const mushrooms = { load: vi.fn(), watch: vi.fn(), setCollected: vi.fn() };
  const room = { code: 'A1B2C3D4E5', role: 'player' as const, name: 'Helden', displayName: 'Ada' };
  const figures = [
    { userId: 'user-1', name: 'Ada', x: 40, y: 60 },
    { userId: 'user-2', name: 'Bela', x: 65, y: 70 },
  ];

  beforeEach(() => {
    vi.resetAllMocks();
    zones.tap.mockResolvedValue({ result: 'none', message: null });
    service.load.mockResolvedValue(figures);
    service.move.mockResolvedValue(undefined);
    npcs.load.mockResolvedValue([]);
    npcs.move.mockResolvedValue(undefined);
    fork.load.mockResolvedValue({ selectedPath: null, hints: [] });
    fork.select.mockResolvedValue(undefined);
    fork.watch.mockResolvedValue(() => {});
    bridge.load.mockResolvedValue({ riddle: null, hint: null, open: false });
    bridge.watch.mockResolvedValue(() => {});
    mushrooms.load.mockResolvedValue([
      { id: 1, visible: true, collected: false },
      { id: 2, visible: true, collected: false },
    ]);
    mushrooms.watch.mockResolvedValue(() => {});
    mushrooms.setCollected.mockResolvedValue(undefined);
    npcs.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        observer.onConnection('connected');
        return () => {};
      },
    );
    service.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        observer.onConnection('connected');
        observer.onChange();
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [TokenMapView],
      providers: [
        { provide: MapTokensService, useValue: service },
        { provide: NpcTokensService, useValue: npcs },
        { provide: ForestForkService, useValue: fork },
        { provide: OwlBridgeService, useValue: bridge },
        { provide: GlowMushroomsService, useValue: mushrooms },
        { provide: SceneZonesService, useValue: zones },
      ],
    });
  });

  function create(role: 'player' | 'dm' = 'player') {
    const fixture = TestBed.createComponent(TokenMapView);
    fixture.componentRef.setInput(
      'room',
      role === 'player' ? room : { code: room.code, role: 'dm', name: room.name },
    );
    fixture.componentRef.setInput('roomId', 'room-1');
    fixture.componentRef.setInput('userId', 'user-1');
    fixture.componentRef.setInput('map', 'tavern');
    fixture.detectChanges();
    return fixture;
  }

  it('lässt Spieler einen gemeinsamen Weg auf der Karte wählen', async () => {
    const fixture = create();
    fixture.componentRef.setInput('map', 'forest_fork');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.path-marker')).toHaveLength(3);
      expect(fixture.nativeElement.querySelector('.path-marker').disabled).toBe(false);
    });
    fork.load.mockResolvedValue({ selectedPath: 'narrow', hints: [] });
    fixture.nativeElement.querySelectorAll('.path-marker')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.path-marker')[1].getAttribute('aria-pressed'))
        .toBe('true');
    });
    expect(fork.select).toHaveBeenCalledWith(room.code, 'narrow');
    expect(fixture.nativeElement.textContent).toContain('Gemeinsame Wahl: Schmaler Weg');
  });

  it('zeigt den freigegebenen Brückenweg und das Rätsel auf der Szenenkarte', async () => {
    bridge.load.mockResolvedValue({ riddle: 'Ein Rätsel?', hint: null, open: true });
    const fixture = create();
    fixture.componentRef.setInput('map', 'owl_bridge');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.bridge-indicator')?.textContent).toContain(
        'Weg freigegeben',
      );
      expect(fixture.nativeElement.textContent).toContain('Ein Rätsel?');
    });
    expect(bridge.load).toHaveBeenCalledWith(room.code);
    expect(fixture.nativeElement.textContent).not.toContain('Hinweis der Eule');
  });

  it('zeigt zwei Pilze und das Schattenwesen und markiert einen eingesammelten Pilz', async () => {
    let update: (() => void) | undefined;
    mushrooms.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    npcs.load.mockImplementation(async (_roomId: string, map: string) =>
      map === 'glow_mushrooms'
        ? [{ key: 'large_shadow', name: 'Großes Schattenwesen', visible: true, x: 57, y: 25 }]
        : [],
    );
    const fixture = create();
    fixture.componentRef.setInput('map', 'glow_mushrooms');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.mushroom-marker')).toHaveLength(2);
      expect(fixture.nativeElement.querySelector('.mushroom-cover')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.token[title="Großes Schattenwesen"]')).not.toBeNull();
    });
    expect(fixture.nativeElement.querySelector('.mushroom-cover').style.backgroundImage)
      .toContain('maps/gluehpilze-2-5d.png');
    expect(
      fixture.nativeElement
        .querySelector('.token[title="Großes Schattenwesen"]')
        .classList.contains('movable'),
    ).toBe(false);
    expect(mushrooms.load).toHaveBeenCalledWith(room.code, false);
    mushrooms.load.mockResolvedValue([
      { id: 1, visible: true, collected: true },
      { id: 2, visible: true, collected: false },
    ]);
    fixture.nativeElement.querySelector('.mushroom-marker').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.mushroom-marker').getAttribute('aria-label'))
        .toBe('Pilz 1 eingesammelt');
      expect(fixture.nativeElement.textContent).toContain('Pilz 1 · Eingesammelt');
    });
    expect(mushrooms.setCollected).toHaveBeenCalledWith(room.code, 1, true);
    expect(fixture.nativeElement.querySelector('.mushroom-marker').disabled).toBe(true);
    mushrooms.load.mockResolvedValue([
      { id: 1, visible: true, collected: true },
      { id: 2, visible: true, collected: false },
      { id: 3, visible: true, collected: false },
    ]);
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.mushroom-marker')).toHaveLength(3);
      expect(fixture.nativeElement.querySelector('.mushroom-cover')).toBeNull();
    });
  });

  it('zeigt auch auf dem DM-Tablet nur freigegebene Pilze und erlaubt die Bewegung des Schattens', async () => {
    npcs.load.mockImplementation(async (_roomId: string, map: string) =>
      map === 'glow_mushrooms'
        ? [{ key: 'large_shadow', name: 'Großes Schattenwesen', visible: true, x: 57, y: 25 }]
        : [],
    );
    const fixture = create('dm');
    fixture.componentRef.setInput('map', 'glow_mushrooms');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.mushroom-marker')).toHaveLength(2);
      expect(fixture.nativeElement.querySelector('.token[title="Großes Schattenwesen"]')).not.toBeNull();
    });
    expect(mushrooms.load).toHaveBeenCalledWith(room.code, false);
    const shadow = fixture.nativeElement.querySelector('.token[title="Großes Schattenwesen"]') as HTMLButtonElement;
    shadow.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await vi.waitFor(() =>
      expect(npcs.move).toHaveBeenCalledWith(room.code, 'glow_mushrooms', 'large_shadow', 58, 25),
    );
  });

  it('meldet das Antippen eines NSC nur Spielern, nicht der Spielleitung', async () => {
    npcs.load.mockResolvedValue([{ key: 'mara', name: 'Mara', visible: true, x: 76, y: 51 }]);
    const selected: string[] = [];
    const playerFixture = create();
    playerFixture.componentInstance.npcSelected.subscribe((key: string) => selected.push(key));
    await vi.waitFor(() => {
      playerFixture.detectChanges();
      expect(playerFixture.nativeElement.querySelectorAll('.token')).toHaveLength(3);
    });
    (playerFixture.nativeElement.querySelectorAll('.token')[2] as HTMLButtonElement).click();
    expect(selected).toEqual(['mara']);
    playerFixture.destroy();

    const dmFixture = create('dm');
    dmFixture.componentInstance.npcSelected.subscribe((key: string) => selected.push(key));
    await vi.waitFor(() => {
      dmFixture.detectChanges();
      expect(dmFixture.nativeElement.querySelectorAll('.token')).toHaveLength(3);
    });
    (dmFixture.nativeElement.querySelectorAll('.token')[2] as HTMLButtonElement).click();
    expect(selected).toEqual(['mara']);
  });

  it('meldet Tipps auf die freie Karte in Prozent an die Zonen, aber nie für die Spielleitung', async () => {
    zones.tap.mockResolvedValue({ result: 'missing', message: 'Dafür brauchst du die Laterne.' });
    const messages: string[] = [];
    const fixture = create();
    fixture.componentInstance.sceneMessage.subscribe((text: string) => messages.push(text));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    const surface = fixture.nativeElement.querySelector('.map-surface') as HTMLElement;
    vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({
      left: 10, top: 20, width: 200, height: 100, right: 210, bottom: 120, x: 10, y: 20,
      toJSON: () => ({}),
    });
    surface.click();
    await fixture.componentInstance.tapAt(110, 70);
    expect(zones.tap).toHaveBeenCalledWith(room.code, 'tavern', 50, 50, null);
    expect(messages).toEqual(['Dafür brauchst du die Laterne.']);

    zones.tap.mockClear();
    await fixture.componentInstance.tapAt(5, 70);
    expect(zones.tap).not.toHaveBeenCalled();
    fixture.destroy();

    const dmFixture = create('dm');
    await dmFixture.componentInstance.tapAt(110, 70);
    expect(zones.tap).not.toHaveBeenCalled();
  });

  it('zeigt sichtbare NSC und erlaubt nur der Spielleitung, sie zu bewegen', async () => {
    npcs.load.mockResolvedValue([{ key: 'mara', name: 'Mara', visible: true, x: 76, y: 51 }]);
    const playerFixture = create();
    await vi.waitFor(() => {
      playerFixture.detectChanges();
      expect(playerFixture.nativeElement.querySelectorAll('.token')).toHaveLength(3);
    });
    const playerNpc = playerFixture.nativeElement.querySelectorAll(
      '.token',
    )[2] as HTMLButtonElement;
    expect(playerNpc.textContent).toContain('Mara');
    expect(playerNpc.classList.contains('movable')).toBe(false);
    expect(playerNpc.disabled).toBe(false);
    playerNpc.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(npcs.move).not.toHaveBeenCalled();
    expect(npcs.load).toHaveBeenCalledWith('room-1', 'tavern', true);
    playerFixture.destroy();

    const dmFixture = create('dm');
    await vi.waitFor(() => {
      dmFixture.detectChanges();
      expect(dmFixture.nativeElement.querySelectorAll('.token')).toHaveLength(3);
    });
    const dmNpc = dmFixture.nativeElement.querySelectorAll('.token')[2] as HTMLButtonElement;
    expect(dmNpc.disabled).toBe(false);
    dmNpc.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await vi.waitFor(() =>
      expect(npcs.move).toHaveBeenCalledWith(room.code, 'tavern', 'mara', 75, 51),
    );
    expect(service.move).not.toHaveBeenCalled();
    await dmFixture.whenStable();
    npcs.move.mockRejectedValue(new Error('access denied'));
    dmFixture.nativeElement
      .querySelectorAll('.token')[2]
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await vi.waitFor(() => {
      dmFixture.detectChanges();
      expect(dmFixture.nativeElement.textContent).toContain(
        'Figurenposition konnte nicht gespeichert werden',
      );
    });
  });

  it('aktualisiert NSC bei Weltänderungen und entfernt verborgene Figuren', async () => {
    let update: (() => void) | undefined;
    npcs.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    npcs.load.mockResolvedValue([{ key: 'mara', name: 'Mara', visible: true, x: 76, y: 51 }]);
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara');
    });
    npcs.load.mockResolvedValue([]);
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Mara');
    });
    expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
  });

  it('synchronisiert die freigegebenen Tavernenfiguren unabhängig von der Hütte', async () => {
    let update: (() => void) | undefined;
    const baba = { key: 'baba_yaga', name: 'Baba Jaga', visible: true, x: 44, y: 44 };
    const leni = { key: 'leni', name: 'Leni', visible: true, x: 53, y: 38 };
    npcs.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(npcs.load).toHaveBeenCalledWith('room-1', 'tavern', true);
    });
    expect(fixture.nativeElement.querySelector('.token[title="Leni"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.token[title="Baba Jaga"]')).toBeNull();
    npcs.load.mockImplementation(async (_id: string, map: string) =>
      map === 'tavern' ? [baba, leni] : [],
    );
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token[title="Leni"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.token[title="Baba Jaga"]')).not.toBeNull();
    });
    const leniToken = fixture.nativeElement.querySelector('.token[title="Leni"]') as HTMLButtonElement;
    expect(leniToken.classList.contains('movable')).toBe(false);
    fixture.componentRef.setInput('room', { code: room.code, role: 'dm', name: room.name });
    fixture.detectChanges();
    leniToken.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await vi.waitFor(() =>
      expect(npcs.move).toHaveBeenCalledWith(room.code, 'tavern', 'leni', 54, 38),
    );
    await fixture.whenStable();
    fixture.componentRef.setInput('map', 'hut');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(npcs.load).toHaveBeenCalledWith('room-1', 'hut', true);
      expect(fixture.nativeElement.querySelector('.token[title="Leni"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('.token[title="Baba Jaga"]')).toBeNull();
    });
  });

  it('synchronisiert sichtbare Hüttenfiguren und lässt nur die Spielleitung sie bewegen', async () => {
    let update: (() => void) | undefined;
    npcs.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    const fixture = create();
    fixture.componentRef.setInput('map', 'hut');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(npcs.load).toHaveBeenCalledWith('room-1', 'hut', true);
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    expect(fixture.nativeElement.querySelector('.token[title="Baba Jaga"]')).toBeNull();
    npcs.load.mockResolvedValue([
      { key: 'baba_yaga', name: 'Baba Jaga', visible: true, x: 39, y: 42 },
    ]);
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token[title="Baba Jaga"]')).not.toBeNull();
    });
    const npc = fixture.nativeElement.querySelectorAll('.token')[2] as HTMLButtonElement;
    expect(npc.classList.contains('movable')).toBe(false);(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(npcs.move).not.toHaveBeenCalled();
    fixture.componentRef.setInput('room', { code: room.code, role: 'dm', name: room.name });
    fixture.detectChanges();
    expect(npc.disabled).toBe(false);
    npc.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await vi.waitFor(() =>
      expect(npcs.move).toHaveBeenCalledWith(room.code, 'hut', 'baba_yaga', 40, 42),
    );
    await fixture.whenStable();
    npcs.load.mockResolvedValue([]);
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token[title="Baba Jaga"]')).toBeNull();
    });
  });

  it('zeigt drei Schattenwesen nur auf der Waldkampfkarte und synchronisiert ihre Bewegung', async () => {
    let update: (() => void) | undefined;
    const shadows = [
      { key: 'shadow_1', name: 'Schatten 1', visible: true, x: 32, y: 42 },
      { key: 'shadow_2', name: 'Schatten 2', visible: true, x: 68, y: 42 },
      { key: 'shadow_3', name: 'Schatten 3', visible: true, x: 50, y: 30 },
    ];
    npcs.load.mockImplementation(async (_roomId: string, map: string) =>
      map === 'forest_encounter' ? shadows : [],
    );
    npcs.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    const fixture = create('dm');
    fixture.componentRef.setInput('map', 'forest_encounter');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(5);
    });
    expect(npcs.load).toHaveBeenCalledWith('room-1', 'forest_encounter', true);
    const shadow = fixture.nativeElement.querySelectorAll('.token')[3] as HTMLButtonElement;
    expect(shadow.querySelector('.token-icon')?.textContent).toContain('S2');
    fixture.componentRef.setInput('room', room);
    fixture.detectChanges();
    expect(shadow.classList.contains('movable')).toBe(false);
    shadow.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(npcs.move).not.toHaveBeenCalled();
    fixture.componentRef.setInput('room', { code: room.code, role: 'dm', name: room.name });
    fixture.detectChanges();
    expect(shadow.disabled).toBe(false);
    shadow.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await vi.waitFor(() =>
      expect(npcs.move).toHaveBeenCalledWith(room.code, 'forest_encounter', 'shadow_2', 69, 42),
    );
    await fixture.whenStable();
    npcs.load.mockImplementation(async (_roomId: string, map: string) =>
      map === 'forest_encounter' ? [shadows[0], shadows[2]] : [],
    );
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Schatten 2');
    });
    expect(fixture.nativeElement.textContent).toContain('Schatten 1');
    expect(fixture.nativeElement.textContent).toContain('Schatten 3');
    fixture.componentRef.setInput('map', 'hut');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Schatten 1');
    });
  });

  it('zeigt einen NSC-Ladefehler auch ohne Fehler bei den Spielerfiguren', async () => {
    npcs.load.mockRejectedValue(new Error('NPC load failed'));
    const fixture = create();
    fixture.componentRef.setInput('map', 'forest_encounter');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('NSC-Figuren konnten nicht geladen');
    });
    expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('NSC erneut laden');
  });

  it('meldet eine unterbrochene NSC-Verbindung unabhängig von Spielerfiguren', async () => {
    npcs.watch.mockImplementation(
      async (_id: string, observer: { onConnection(status: string): void }) => {
        observer.onConnection('disconnected');
        return () => {};
      },
    );
    const fixture = create();
    fixture.componentRef.setInput('map', 'forest_encounter');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        'NSC-Änderungen werden nicht automatisch aktualisiert',
      );
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    expect(fixture.nativeElement.textContent).toContain('NSC erneut verbinden');
  });

  it('verwirft verspätete NSC-Daten beim Gruppenwechsel', async () => {
    let resolveOld:
      | ((value: { key: string; name: string; visible: boolean; x: number; y: number }[]) => void)
      | undefined;
    npcs.load.mockImplementation((roomId: string) =>
      roomId === 'room-1'
        ? new Promise((resolve) => {
            resolveOld = resolve;
          })
        : Promise.resolve([{ key: 'forester', name: 'Förster', visible: true, x: 61, y: 36 }]),
    );
    const fixture = create();
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomId', 'room-2');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Förster');
    });
    resolveOld?.([{ key: 'mara', name: 'Mara', visible: true, x: 76, y: 51 }]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Mara');
  });

  it('erlaubt Spielern nur die eigene Figur per Tastatur zu bewegen', async () => {
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    const buttons = fixture.nativeElement.querySelectorAll(
      '.token',
    ) as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].disabled).toBe(false);
    expect(buttons[1].disabled).toBe(true);
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true }));
    await vi.waitFor(() =>
      expect(service.move).toHaveBeenCalledWith(room.code, 'tavern', 'user-1', 45, 60),
    );
    expect(service.move).toHaveBeenCalledTimes(1);
  });

  it('erlaubt der Spielleitung fremde Figuren auf der Hütte zu bewegen', async () => {
    const fixture = create('dm');
    fixture.componentRef.setInput('map', 'hut');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    const button = fixture.nativeElement.querySelectorAll('.token')[1] as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    await vi.waitFor(() =>
      expect(service.move).toHaveBeenCalledWith(room.code, 'hut', 'user-2', 65, 69),
    );
  });

  it.each([
    'forest_edge',
    'forest_encounter',
    'forest_fork',
    'owl_bridge',
    'glow_mushrooms',
  ] as const)('speichert Figurenpositionen für die gewählte Szenenkarte %s', async (map) => {
    const fixture = create();
    fixture.componentRef.setInput('map', map);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    const button = fixture.nativeElement.querySelector('.token') as HTMLButtonElement;
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await vi.waitFor(() =>
      expect(service.move).toHaveBeenCalledWith(room.code, map, 'user-1', 41, 60),
    );
    expect(service.load).toHaveBeenCalledWith('room-1', map);
  });

  it('wählt am Tisch die bewegte Figur aus, ohne die Auswahl beim Loslassen zu entfernen', async () => {
    const fixture = create();
    fixture.componentRef.setInput('table', true);
    fixture.detectChanges();
    const selected: string[] = [];
    fixture.componentInstance.playerSelected.subscribe((id: string) => selected.push(id));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    const button = fixture.nativeElement.querySelectorAll('.token')[1] as HTMLButtonElement;
    button.setPointerCapture = vi.fn();
    const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10, button: 0 });
    Object.defineProperties(down, { pointerId: { value: 1 }, isPrimary: { value: true } });
    button.dispatchEvent(down);
    expect(selected).toEqual(['user-2']);
  });

  it('speichert eine gezogene Figur innerhalb der Kartengrenzen', async () => {
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token')).not.toBeNull();
    });
    const button = fixture.nativeElement.querySelector('.token') as HTMLButtonElement;
    const surface = fixture.nativeElement.querySelector('.map-surface') as HTMLElement;
    button.setPointerCapture = vi.fn();
    vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      width: 400,
      height: 200,
      right: 500,
      bottom: 300,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });
    const pointer = (type: string, x: number, y: number) => {
      const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        isPrimary: { value: true },
      });
      button.dispatchEvent(event);
    };
    pointer('pointerdown', 260, 220);
    pointer('pointermove', 900, 0);
    fixture.detectChanges();
    expect(button.style.left).toBe('95%');
    expect(button.style.top).toBe('5%');
    pointer('pointerup', 900, 0);
    await vi.waitFor(() =>
      expect(service.move).toHaveBeenCalledWith(room.code, 'tavern', 'user-1', 95, 5),
    );
  });

  it('aktualisiert Figuren nach Realtime-Änderungen und meldet Speicherfehler', async () => {
    let update: (() => void) | undefined;
    service.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      update = observer.onChange;
      return () => {};
    });
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    service.load.mockResolvedValue([{ ...figures[0], x: 75 }]);
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token').style.left).toBe('75%');
    });
    service.move.mockRejectedValue(new Error('access denied'));
    fixture.nativeElement
      .querySelector('.token')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        'Figurenposition konnte nicht gespeichert werden',
      );
    });
  });

  it('verwirft verspätete Figuren einer zuvor angezeigten Karte', async () => {
    let resolveTavern: ((value: typeof figures) => void) | undefined;
    service.load.mockImplementation((_roomId: string, map: string) =>
      map === 'tavern'
        ? new Promise((resolve) => {
            resolveTavern = resolve;
          })
        : Promise.resolve([{ ...figures[1], name: 'Hütte' }]),
    );
    const fixture = create();
    await vi.waitFor(() => expect(resolveTavern).toBeDefined());
    fixture.componentRef.setInput('map', 'hut');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token')?.textContent).toContain('Hütte');
    });
    resolveTavern?.(figures);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).not.toContain('Ada');
  });
});
