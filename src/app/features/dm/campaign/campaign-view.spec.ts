import { TestBed } from '@angular/core/testing';
import { CampaignService } from '../../../core/campaign.service';
import { WorldService } from '../../../core/world.service';
import { CampaignView } from './campaign-view';

describe('Kampagnensteuerung', () => {
  const campaign = { load: vi.fn(), move: vi.fn() };
  const worlds = { load: vi.fn(), watch: vi.fn() };
  const tavern = { scene: 'tavern', notes: 'Mara bittet um Hilfe.' };
  const forest = { scene: 'forest_edge', notes: 'Spuren führen in den Wald.' };

  beforeEach(() => {
    vi.resetAllMocks();
    campaign.load.mockResolvedValue(tavern);
    worlds.load.mockResolvedValue({ roomId: 'room-1' });
    worlds.watch.mockResolvedValue(() => {});
    TestBed.configureTestingModule({
      imports: [CampaignView],
      providers: [
        { provide: CampaignService, useValue: campaign },
        { provide: WorldService, useValue: worlds },
      ],
    });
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
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(campaign.move).toHaveBeenCalledWith('A1B2C3D4E5', 'forest_edge');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Spuren führen in den Wald');
    });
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
