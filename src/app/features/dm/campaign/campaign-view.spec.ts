import { TestBed } from '@angular/core/testing';
import { CampaignService } from '../../../core/campaign.service';
import { WorldService } from '../../../core/world.service';
import { CampaignView } from './campaign-view';

describe('Kampagnensteuerung', () => {
  const campaign = { load: vi.fn(), move: vi.fn() };
  const worlds = { load: vi.fn(), watch: vi.fn(), setSharedMapView: vi.fn() };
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
    worlds.load.mockResolvedValue({ roomId: 'room-1', sharedMapView: 'detail' });
    worlds.watch.mockResolvedValue(() => {});
    TestBed.configureTestingModule({
      imports: [CampaignView],
      providers: [
        { provide: CampaignService, useValue: campaign },
        { provide: WorldService, useValue: worlds },
      ],
    });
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
    worlds.load.mockResolvedValue({ roomId: 'room-1', sharedMapView: 'region' });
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
