import { TestBed } from '@angular/core/testing';
import { CampaignService } from './campaign.service';
import { SupabaseService } from '../auth/supabase.service';

describe('CampaignService', () => {
  const rpc = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseService, useValue: { client: { rpc } } }],
    });
  });

  it('lädt DM-Hinweise und speichert den gewählten Ort', async () => {
    rpc.mockResolvedValue({ data: { scene: 'forest_encounter', notes: 'Schatten' }, error: null });
    const service = TestBed.inject(CampaignService);
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual({
      scene: 'forest_encounter',
      notes: 'Schatten',
    });
    await service.move('A1B2C3D4E5', 'forest_encounter');
    expect(rpc).toHaveBeenCalledWith('set_campaign_scene', {
      room_code: 'A1B2C3D4E5',
      target_scene: 'forest_encounter',
    });
  });

  it('meldet verweigerten Zugriff und ungültige Daten', async () => {
    const service = TestBed.inject(CampaignService);
    rpc.mockResolvedValueOnce({ data: null, error: new Error('access denied') });
    await expect(service.load('A1B2C3D4E5')).rejects.toThrow('access denied');
    rpc.mockResolvedValueOnce({ data: { scene: 'castle', notes: 'x' }, error: null });
    await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Kampagnendaten');
  });
});
