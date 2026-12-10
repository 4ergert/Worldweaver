import { TestBed } from '@angular/core/testing';
import { NpcTokensService } from './npc-tokens.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from './world.service';

describe('NpcTokensService', () => {
  const rpc = vi.fn();
  const order = vi.fn();
  const eq = vi.fn();
  const select = vi.fn();
  const from = vi.fn();
  const query = { select, eq, order };
  const worlds = { watch: vi.fn() };
  const row = { npc_key: 'mara', display_name: 'Mara', visible: true, x: 76, y: 51 };

  beforeEach(() => {
    vi.resetAllMocks();
    from.mockReturnValue(query);
    select.mockReturnValue(query);
    eq.mockReturnValue(query);
    order.mockResolvedValue({ data: [row], error: null });
    rpc.mockResolvedValue({ error: null });
    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: { client: { from, rpc } } },
        { provide: WorldService, useValue: worlds },
      ],
    });
  });

  it('lädt für die gemeinsame Karte nur sichtbare NSC der gewählten Gruppe', async () => {
    const service = TestBed.inject(NpcTokensService);
    await expect(service.load('room-1', 'tavern', true)).resolves.toEqual([
      { key: 'mara', name: 'Mara', visible: true, x: 76, y: 51 },
    ]);
    expect(from).toHaveBeenCalledWith('game_npc_tokens');
    expect(eq.mock.calls).toEqual([
      ['room_id', 'room-1'],
      ['map_id', 'tavern'],
      ['visible', true],
    ]);
    order.mockResolvedValueOnce({ data: [{ ...row, visible: false }], error: null });
    await expect(service.load('room-1', 'tavern', true)).rejects.toThrow('Ungültige NSC');
    order.mockResolvedValueOnce({ data: [{ ...row, visible: false }], error: null });
    await expect(service.load('room-1', 'tavern', false)).resolves.toMatchObject([
      { visible: false },
    ]);
  });

  it('leitet Bewegung und Sichtbarkeit an die geschützten RPCs weiter und meldet Fehler', async () => {
    const service = TestBed.inject(NpcTokensService);
    await service.move('A1B2C3D4E5', 'tavern', 'mara', 75, 51);
    expect(rpc).toHaveBeenCalledWith('move_game_npc_token', {
      room_code: 'A1B2C3D4E5',
      target_map: 'tavern',
      target_npc: 'mara',
      target_x: 75,
      target_y: 51,
    });
    await service.setVisible('A1B2C3D4E5', 'tavern', 'mara', false);
    expect(rpc).toHaveBeenCalledWith('set_game_npc_visibility', {
      room_code: 'A1B2C3D4E5',
      target_map: 'tavern',
      target_npc: 'mara',
      target_visible: false,
    });
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.setVisible('A1B2C3D4E5', 'tavern', 'mara', true)).rejects.toThrow(
      'access denied',
    );
    order.mockResolvedValueOnce({ data: [{ ...row, x: 96 }], error: null });
    await expect(service.load('room-1', 'tavern', false)).rejects.toThrow('Ungültige NSC');
  });
});
