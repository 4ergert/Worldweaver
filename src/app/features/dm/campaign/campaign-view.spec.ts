import { TestBed } from '@angular/core/testing';
import { CampaignService } from '../../../core/campaign/campaign.service';
import { CampaignFinaleService } from '../../../core/campaign/campaign-finale.service';
import { ForestForkService } from '../../../core/campaign/forest-fork.service';
import { GlowMushroomsService } from '../../../core/campaign/glow-mushrooms.service';
import { WorldService } from '../../../core/world/world.service';
import { NpcTokensService } from '../../../core/world/npc-tokens.service';
import { OwlBridgeService } from '../../../core/campaign/owl-bridge.service';
import { CampaignView } from './campaign-view';

describe('Kampagnensteuerung', () => {
  const campaign = { load: vi.fn(), move: vi.fn() };
  const npcs = { load: vi.fn(), watch: vi.fn(), setVisible: vi.fn() };
  const forkService = { load: vi.fn(), watch: vi.fn(), setHintVisible: vi.fn() };
  const bridgeService = { load: vi.fn(), watch: vi.fn(), setState: vi.fn() };
  const mushroomService = { load: vi.fn(), watch: vi.fn(), setCollected: vi.fn(), setThirdVisible: vi.fn() };
  const finaleService = { load: vi.fn(), watch: vi.fn(), setVisible: vi.fn() };
  const worlds = {
    load: vi.fn(),
    watch: vi.fn(),
    setSharedMapView: vi.fn(),
    revealForestWaypoint: vi.fn(),
    coverForestWaypoint: vi.fn(),
  };
  const defaultWorld = { roomId: 'room-1', sharedMapView: 'detail', revealedWaypoints: ['tavern'] };
  const tavern = { scene: 'tavern', notes: 'Mara bittet um Hilfe.' };
  const forest = { scene: 'forest_edge', notes: 'Spuren führen in den Wald.' };
  const encounter = { scene: 'forest_encounter', notes: 'Drei Schattenwesen greifen an.' };
  const bridge = { scene: 'owl_bridge', notes: 'Die Eule fragt nach dem Atem.' };
  const fork = { scene: 'forest_fork', notes: 'Drei Wege führen zur Brücke.' };
  const hut = { scene: 'baba_yaga_hut', notes: 'Leni ist bei Baba Jaga.' };
  const mushrooms = { scene: 'glow_mushrooms', notes: 'Die Gruppe sucht drei Glühpilze.' };
  const ending = { scene: 'campaign_ending', notes: 'Mara und Leni sind wieder vereint.' };

  beforeEach(() => {
    vi.resetAllMocks();
    campaign.load.mockResolvedValue(tavern);
    npcs.load.mockResolvedValue([]);
    npcs.watch.mockResolvedValue(() => {});
    forkService.load.mockResolvedValue({ selectedPath: null, hints: [] });
    forkService.watch.mockResolvedValue(() => {});
    bridgeService.load.mockResolvedValue({ riddle: null, hint: null, open: false });
    bridgeService.watch.mockResolvedValue(() => {});
    mushroomService.load.mockResolvedValue([
      { id: 1, visible: true, collected: false },
      { id: 2, visible: true, collected: false },
      { id: 3, visible: false, collected: false },
    ]);
    mushroomService.watch.mockResolvedValue(() => {});
    finaleService.load.mockResolvedValue({ text: null });
    finaleService.watch.mockResolvedValue(() => {});
    worlds.load.mockResolvedValue(defaultWorld);
    worlds.watch.mockResolvedValue(() => {});
    TestBed.configureTestingModule({
      imports: [CampaignView],
      providers: [
        { provide: CampaignService, useValue: campaign },
        { provide: WorldService, useValue: worlds },
        { provide: NpcTokensService, useValue: npcs },
        { provide: ForestForkService, useValue: forkService },
        { provide: OwlBridgeService, useValue: bridgeService },
        { provide: GlowMushroomsService, useValue: mushroomService },
        { provide: CampaignFinaleService, useValue: finaleService },
      ],
    });
  });

  it('zeigt die Hinweissteuerung bei der Weggabelung', async () => {
    campaign.load.mockResolvedValue(fork);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Hinweis Breiter Weg freigeben');
    });
    expect(forkService.load).toHaveBeenCalledWith('A1B2C3D4E5');
  });

  it('zeigt die Steuerung für die zunächst verborgenen Hüttenfiguren', async () => {
    npcs.load.mockImplementation(async (_roomId: string, map: string) =>
      map === 'hut'
        ? [
            { key: 'baba_yaga', name: 'Baba Jaga', visible: false, x: 39, y: 42 },
            { key: 'leni', name: 'Leni', visible: false, x: 64, y: 35 },
          ]
        : [],
    );
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Hüttenfiguren');
      expect(fixture.nativeElement.textContent).toContain('Baba Jaga einblenden');
      expect(fixture.nativeElement.textContent).toContain('Leni einblenden');
    });
  });

  it('zeigt die Pilz- und Schattensteuerung auf der Glühpilzlichtung', async () => {
    campaign.load.mockResolvedValue(mushrooms);
    npcs.load.mockImplementation(async (_roomId: string, map: string) =>
      map === 'glow_mushrooms'
        ? [{ key: 'large_shadow', name: 'Großes Schattenwesen', visible: true, x: 57, y: 25 }]
        : [],
    );
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Pilz 3 einblenden');
      expect(fixture.nativeElement.textContent).toContain('Großes Schattenwesen ausblenden');
    });
    expect(mushroomService.load).toHaveBeenCalledWith('A1B2C3D4E5', true);
  });

  it('zeigt die Freigabe für den Abschluss in der letzten Szene', async () => {
    campaign.load.mockResolvedValue(ending);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Abschlusstext einblenden');
    });
    expect(finaleService.load).toHaveBeenCalledWith('A1B2C3D4E5');
  });

  it('zeigt die Eulensteuerung und lässt den Szenenwechsel unabhängig vom Brückenstatus zu', async () => {
    campaign.load.mockResolvedValue(bridge);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Rätsel einblenden');
    });
    expect(bridgeService.load).toHaveBeenCalledWith('A1B2C3D4E5');
    const next = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Weiter: Baba Jagas Hütte'));
    expect(next?.disabled).toBe(false);
  });

  it('zeigt die vollständige DM-Karte und deckt einen Bereich für die Gruppe auf', async () => {
    worlds.revealForestWaypoint.mockResolvedValue(undefined);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.waypoint-marker')).toHaveLength(7);
    });
    expect(fixture.nativeElement.querySelector('.forest-overview img')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.fog-waypoints button')).toHaveLength(7);
    worlds.load.mockResolvedValue({
      ...defaultWorld,
      revealedWaypoints: ['tavern', 'forest_edge'],
    });
    fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].textContent,
      ).toContain('zudecken');
    });
    expect(worlds.revealForestWaypoint).toHaveBeenCalledWith('A1B2C3D4E5', 'forest_edge');
    worlds.revealForestWaypoint.mockRejectedValue(new Error('access denied'));
    fixture.nativeElement.querySelectorAll('.fog-waypoints button')[2].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Kartenbereich konnte nicht geändert');
    });
    expect(
      fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].textContent,
    ).toContain('zudecken');
  });

  it('deckt einen Ort wieder zu und meldet Fehler, ohne den Stand vorzutäuschen', async () => {
    worlds.coverForestWaypoint.mockResolvedValue(undefined);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.fog-waypoints button')?.textContent).toContain(
        'Taverne zudecken',
      );
    });
    worlds.load.mockResolvedValue({ ...defaultWorld, revealedWaypoints: [] });
    fixture.nativeElement.querySelector('.fog-waypoints button').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.fog-waypoints button').textContent).toContain(
        'Taverne aufdecken',
      );
    });
    expect(worlds.coverForestWaypoint).toHaveBeenCalledWith('A1B2C3D4E5', 'tavern');

    worlds.load.mockResolvedValue({ ...defaultWorld, revealedWaypoints: ['forest_edge'] });
    worlds.revealForestWaypoint.mockResolvedValue(undefined);
    fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].textContent,
      ).toContain('zudecken');
    });
    worlds.coverForestWaypoint.mockRejectedValue(new Error('access denied'));
    fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Kartenbereich konnte nicht geändert');
    });
    expect(
      fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].textContent,
    ).toContain('zudecken');
  });

  it('verwirft eine verspätete Freigabe nach Gruppenwechsel', async () => {
    let finish: (() => void) | undefined;
    worlds.revealForestWaypoint.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    worlds.load.mockImplementation(async (code: string) =>
      code === 'A1B2C3D4E5'
        ? defaultWorld
        : { ...defaultWorld, roomId: 'room-2', revealedWaypoints: ['tavern', 'owl_bridge'] },
    );
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].textContent,
      ).toContain('aufdecken');
    });
    fixture.nativeElement.querySelectorAll('.fog-waypoints button')[1].click();
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelectorAll('.fog-waypoints button')[4].textContent,
      ).toContain('zudecken');
    });
    finish?.();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.fog-waypoints button')).toHaveLength(7);
    expect(fixture.nativeElement.querySelectorAll('.fog-waypoints li')[4].textContent).toContain(
      'Aufgedeckt',
    );
    expect(fixture.nativeElement.querySelectorAll('.fog-waypoints li')[1].textContent).toContain(
      'aufdecken',
    );
  });

  it('speichert die gemeinsame Ansicht und meldet Fehler', async () => {
    worlds.setSharedMapView.mockResolvedValue(undefined);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Aktuell: Aktueller Ort');
    });
    worlds.load.mockResolvedValue({ ...defaultWorld, sharedMapView: 'region' });
    const buttons = fixture.nativeElement
      .querySelectorAll('.scene-actions')[1]
      .querySelectorAll('button');
    buttons[0].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Aktuell: Waldübersicht');
    });
    expect(worlds.setSharedMapView).toHaveBeenCalledWith('A1B2C3D4E5', 'region');
    worlds.setSharedMapView.mockRejectedValue(new Error('access denied'));
    buttons[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        'gemeinsame Ansicht konnte nicht gespeichert werden',
      );
    });
    expect(fixture.nativeElement.textContent).toContain('Aktuell: Waldübersicht');
  });

  it('speichert den Ortswechsel und zeigt die neuen DM-Hinweise', async () => {
    campaign.move.mockResolvedValue(forest);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara bittet um Hilfe');
    });
    campaign.load.mockResolvedValue(forest);
    fixture.nativeElement.querySelector('.scene-actions button:last-child').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(campaign.move).toHaveBeenCalledWith('A1B2C3D4E5', 'forest_edge');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Spuren führen in den Wald');
    });
  });

  it('führt die Gruppe durch den Waldkampf zum Eulenrätsel und erlaubt Zurück', async () => {
    campaign.move
      .mockResolvedValueOnce(forest)
      .mockResolvedValueOnce(encounter)
      .mockResolvedValueOnce(fork)
      .mockResolvedValueOnce(bridge)
      .mockResolvedValueOnce(fork);
    campaign.load
      .mockResolvedValueOnce(tavern)
      .mockResolvedValueOnce(forest)
      .mockResolvedValueOnce(encounter)
      .mockResolvedValueOnce(fork)
      .mockResolvedValueOnce(bridge)
      .mockResolvedValueOnce(fork);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara bittet um Hilfe');
    });

    fixture.nativeElement.querySelector('.scene-actions button:last-child').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Spuren führen in den Wald');
    });

    fixture.nativeElement.querySelector('.scene-actions button:last-child').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Drei Schattenwesen greifen an');
    });
    expect(fixture.nativeElement.textContent).toContain('Schattenwesen');

    fixture.nativeElement.querySelector('.scene-actions button:last-child').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Drei Wege führen zur Brücke');
    });
    fixture.nativeElement.querySelector('.scene-actions button:last-child').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Die Eule fragt nach dem Atem');
    });
    expect(fixture.nativeElement.textContent).toContain('Rätsel der Eule');

    fixture.nativeElement.querySelector('.scene-actions button:first-child').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Drei Wege führen zur Brücke');
    });
    expect(campaign.move.mock.calls.map((call) => call[1])).toEqual([
      'forest_edge',
      'forest_encounter',
      'forest_fork',
      'owl_bridge',
      'forest_fork',
    ]);
  });

  it('führt von der Eule über Baba Jaga zum Abschluss und beendet die Vorwärtsnavigation', async () => {
    campaign.move
      .mockResolvedValueOnce(hut)
      .mockResolvedValueOnce(mushrooms)
      .mockResolvedValueOnce(ending);
    campaign.load
      .mockResolvedValueOnce(bridge)
      .mockResolvedValueOnce(hut)
      .mockResolvedValueOnce(mushrooms)
      .mockResolvedValueOnce(ending);
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Die Eule fragt nach dem Atem');
    });

    fixture.nativeElement.querySelector('.scene-actions button:last-child').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Leni ist bei Baba Jaga');
    });
    fixture.nativeElement.querySelector('.scene-actions button:last-child').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Die Gruppe sucht drei Glühpilze');
    });
    fixture.nativeElement.querySelector('.scene-actions button:last-child').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara und Leni sind wieder vereint');
    });

    expect(fixture.nativeElement.textContent).not.toContain('Weiter:');
    expect(campaign.move.mock.calls.map((call) => call[1])).toEqual([
      'baba_yaga_hut',
      'glow_mushrooms',
      'campaign_ending',
    ]);
  });

  it('verwirft verspätete Szenen nach Gruppenwechsel', async () => {
    let resolve: ((scene: typeof tavern) => void) | undefined;
    campaign.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((done) => {
            resolve = done;
          })
        : Promise.resolve(forest),
    );
    const fixture = TestBed.createComponent(CampaignView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => expect(resolve).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await fixture.whenStable();
    resolve?.(tavern);
    await fixture.whenStable();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Spuren führen in den Wald');
    });
    expect(fixture.nativeElement.textContent).not.toContain('Mara bittet um Hilfe');
  });
});
