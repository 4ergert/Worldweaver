import { TestBed } from '@angular/core/testing';
import { OwlBridgeService } from './owl-bridge.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

describe('OwlBridgeService', () => {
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

  it('akzeptiert verborgene und freigegebene Texte und verwirft ungültige Daten', async () => {
    const service = TestBed.inject(OwlBridgeService);
    const hidden = { riddle: null, hint: null, open: false };
    const revealed = { riddle: 'Ein Rätsel?', hint: 'Ein Hinweis.', open: true };
    rpc.mockResolvedValueOnce({ data: hidden, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual(hidden);
    expect(rpc).toHaveBeenCalledWith('get_owl_bridge', { room_code: 'A1B2C3D4E5' });
    rpc.mockResolvedValueOnce({ data: revealed, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual(revealed);
    for (const data of [
      { ...hidden, open: 'true' },
      { ...hidden, riddle: '' },
      { ...hidden, hint: 12 },
      { hint: null, open: false },
    ]) {
      rpc.mockResolvedValueOnce({ data, error: null });
      await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Steinbrückendaten');
    }
  });

  it('speichert einen einzelnen Zustand und gibt Zugriffsfehler weiter', async () => {
    const service = TestBed.inject(OwlBridgeService);
    rpc.mockResolvedValueOnce({ error: null });
    await service.setState('A1B2C3D4E5', 'hint', true);
    expect(rpc).toHaveBeenCalledWith('set_owl_bridge_state', {
      room_code: 'A1B2C3D4E5',
      target_field: 'hint',
      target_value: true,
    });
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.setState('A1B2C3D4E5', 'open', true)).rejects.toThrow('access denied');
  });
});
