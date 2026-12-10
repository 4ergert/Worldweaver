import { TestBed } from '@angular/core/testing';
import { CampaignFinaleService } from './campaign-finale.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

describe('CampaignFinaleService', () => {
  const rpc = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: { client: { rpc } } },
        { provide: WorldService, useValue: { watch: vi.fn() } },
      ],
    });
  });

  it('validiert verborgenen und freigegebenen Abschlusstext', async () => {
    const service = TestBed.inject(CampaignFinaleService);
    rpc.mockResolvedValueOnce({ data: { text: null }, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual({ text: null });
    expect(rpc).toHaveBeenCalledWith('get_campaign_finale', { room_code: 'A1B2C3D4E5' });
    rpc.mockResolvedValueOnce({ data: { text: 'Ein ruhiger Abend.' }, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual({ text: 'Ein ruhiger Abend.' });
    for (const data of [{}, { text: '' }, { text: 10 }, null]) {
      rpc.mockResolvedValueOnce({ data, error: null });
      await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Abschlussdaten');
    }
  });

  it('speichert die Freigabe und meldet Berechtigungsfehler', async () => {
    const service = TestBed.inject(CampaignFinaleService);
    rpc.mockResolvedValueOnce({ error: null });
    await service.setVisible('A1B2C3D4E5', true);
    expect(rpc).toHaveBeenCalledWith('set_campaign_finale_visible', {
      room_code: 'A1B2C3D4E5',
      target_visible: true,
    });
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.setVisible('A1B2C3D4E5', false)).rejects.toThrow('access denied');
  });
});
