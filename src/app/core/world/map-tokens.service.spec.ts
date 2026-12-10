import { TestBed } from '@angular/core/testing';
import { MapTokensService } from './map-tokens.service';
import { SupabaseService } from '../auth/supabase.service';

describe('MapTokensService', () => {
  const rpc = vi.fn();
  const order = vi.fn();
  const eq = vi.fn();
  const select = vi.fn();
  const from = vi.fn();
  const query = { select, eq, order };

  beforeEach(() => {
    vi.resetAllMocks();
    from.mockReturnValue(query);
    select.mockReturnValue(query);
    eq.mockReturnValue(query);
    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseService, useValue: { client: { from, rpc } } }],
    });
  });

  it('lädt aktive Figuren nur für die gewählte Gruppe und Karte', async () => {
    order.mockResolvedValue({
      data: [{ user_id: 'user-1', display_name: 'Ada', x: 40, y: 60 }],
      error: null,
    });
    const service = TestBed.inject(MapTokensService);
    await expect(service.load('room-1', 'hut')).resolves.toEqual([
      { userId: 'user-1', name: 'Ada', x: 40, y: 60 },
    ]);
    expect(eq.mock.calls).toEqual([
      ['room_id', 'room-1'],
      ['map_id', 'hut'],
      ['active', true],
    ]);
  });

  it('meldet ungültige Daten und verweigerte Bewegungen', async () => {
    order.mockResolvedValue({
      data: [{ user_id: 'user-1', display_name: 'Ada', x: 101, y: 60 }],
      error: null,
    });
    rpc.mockResolvedValue({ error: new Error('access denied') });
    const service = TestBed.inject(MapTokensService);
    await expect(service.load('room-1', 'hut')).rejects.toThrow('Ungültige Figurenpositionen');
    await expect(service.move('A1B2C3D4E5', 'hut', 'user-1', 50, 60)).rejects.toThrow(
      'access denied',
    );
    expect(rpc).toHaveBeenCalledWith('move_game_map_token', {
      room_code: 'A1B2C3D4E5',
      target_user: 'user-1',
      target_map: 'hut',
      target_x: 50,
      target_y: 60,
    });
  });
});
