import { TestBed } from '@angular/core/testing';
import { GlowMushroomsService } from './glow-mushrooms.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

describe('GlowMushroomsService', () => {
  const rpc = vi.fn();
  const visible = [
    { id: 1, visible: true, collected: false },
    { id: 2, visible: true, collected: true },
  ];
  const third = { id: 3, visible: false, collected: false };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: { client: { rpc } } },
        { provide: WorldService, useValue: { watch: vi.fn() } },
      ],
    });
  });

  it('validiert öffentliche und verborgene Pilze getrennt', async () => {
    const service = TestBed.inject(GlowMushroomsService);
    rpc.mockResolvedValueOnce({ data: visible, error: null });
    await expect(service.load('A1B2C3D4E5', false)).resolves.toEqual(visible);
    expect(rpc).toHaveBeenCalledWith('get_glow_mushrooms', {
      room_code: 'A1B2C3D4E5',
      include_hidden: false,
    });
    rpc.mockResolvedValueOnce({ data: [...visible, third], error: null });
    await expect(service.load('A1B2C3D4E5', true)).resolves.toEqual([...visible, third]);
    for (const data of [
      [...visible, third],
      [visible[0], visible[0]],
      [{ id: 1, visible: false, collected: false }, visible[1]],
      [visible[0]],
      [...visible, { id: 4, visible: true, collected: false }],
    ]) {
      rpc.mockResolvedValueOnce({ data, error: null });
      await expect(service.load('A1B2C3D4E5', false)).rejects.toThrow('Ungültige Glühpilzdaten');
    }
    rpc.mockResolvedValueOnce({ data: visible, error: null });
    await expect(service.load('A1B2C3D4E5', true)).rejects.toThrow('Ungültige Glühpilzdaten');
  });

  it('sendet Einsammeln, Zurücklegen und Einblenden an die geschützten Funktionen', async () => {
    const service = TestBed.inject(GlowMushroomsService);
    rpc.mockResolvedValue({ error: null });
    await service.setCollected('A1B2C3D4E5', 1, true);
    expect(rpc).toHaveBeenCalledWith('set_glow_mushroom_collected', {
      room_code: 'A1B2C3D4E5',
      target_mushroom: 1,
      target_collected: true,
    });
    await service.setCollected('A1B2C3D4E5', 1, false);
    expect(rpc).toHaveBeenCalledWith('set_glow_mushroom_collected', {
      room_code: 'A1B2C3D4E5',
      target_mushroom: 1,
      target_collected: false,
    });
    await service.setThirdVisible('A1B2C3D4E5', true);
    expect(rpc).toHaveBeenCalledWith('set_third_glow_mushroom_visible', {
      room_code: 'A1B2C3D4E5',
      target_visible: true,
    });
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.setCollected('A1B2C3D4E5', 1, false)).rejects.toThrow('access denied');
  });
});
