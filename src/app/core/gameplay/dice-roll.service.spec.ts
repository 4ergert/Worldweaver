import { TestBed } from '@angular/core/testing';
import { DiceRollService } from './dice-roll.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

describe('DiceRollService', () => {
  const rpc = vi.fn();
  const roomId = 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f';

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: { client: { rpc } } },
        { provide: WorldService, useValue: { watch: vi.fn() } },
      ],
    });
  });

  it('lädt den letzten Gruppenwurf und fordert einen Wurf auf dem Server an', async () => {
    const service = TestBed.inject(DiceRollService);
    rpc.mockResolvedValueOnce({ data: { roomId, roll: null }, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual({ roomId, roll: null });
    const roll = { playerName: 'Ada', sides: 20, value: 20 };
    rpc.mockResolvedValueOnce({ data: { roomId, roll }, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual({ roomId, roll });
    rpc.mockResolvedValueOnce({ error: null });
    await service.roll('A1B2C3D4E5', 20);
    expect(rpc).toHaveBeenLastCalledWith('roll_group_die', {
      room_code: 'A1B2C3D4E5',
      target_sides: 20,
    });
  });

  it('weist ungültige Würfelresultate zurück und gibt Fehler weiter', async () => {
    const service = TestBed.inject(DiceRollService);
    for (const roll of [
      { playerName: 'Ada', sides: 20, value: 0 },
      { playerName: 'Ada', sides: 20, value: 21 },
      { playerName: 'Ada', sides: 7, value: 1 },
      { playerName: '', sides: 20, value: 1 },
    ]) {
      rpc.mockResolvedValueOnce({ data: { roomId, roll }, error: null });
      await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültiger Würfelwurf');
    }
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.roll('A1B2C3D4E5', 20)).rejects.toThrow('access denied');
  });
});
