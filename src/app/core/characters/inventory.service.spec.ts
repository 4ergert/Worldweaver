import { TestBed } from '@angular/core/testing';
import { InventoryService } from './inventory.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

describe('InventoryService', () => {
  const rpc = vi.fn();
  const roomId = 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f';
  const item = {
    id: '1c2796b3-7168-4daf-a832-7cf8e8d9ea1b',
    name: 'Glühpilz',
    quantity: 1,
    mushroomId: 1,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: { client: { rpc } } },
        { provide: WorldService, useValue: { watch: vi.fn() } },
      ],
    });
  });

  it('lädt, speichert und entfernt Gegenstände im gewählten Raum', async () => {
    const service = TestBed.inject(InventoryService);
    rpc.mockResolvedValueOnce({ data: { roomId, items: [item] }, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual({ roomId, items: [item] });
    rpc.mockResolvedValueOnce({ error: null });
    await service.save('A1B2C3D4E5', null, ' Seil ', 2);
    expect(rpc).toHaveBeenLastCalledWith('save_inventory_item', {
      room_code: 'A1B2C3D4E5',
      item_id: null,
      item_name: 'Seil',
      item_quantity: 2,
    });
    rpc.mockResolvedValueOnce({ error: null });
    await service.remove('A1B2C3D4E5', item.id);
    expect(rpc).toHaveBeenLastCalledWith('delete_inventory_item', {
      room_code: 'A1B2C3D4E5',
      item_id: item.id,
    });
  });

  it('weist ungültige Pilze und Anzahlen zurück und gibt Fehler weiter', async () => {
    const service = TestBed.inject(InventoryService);
    for (const bad of [
      { ...item, quantity: 2 },
      { ...item, quantity: 0 },
      { ...item, mushroomId: 4 },
    ]) {
      rpc.mockResolvedValueOnce({ data: { roomId, items: [bad] }, error: null });
      await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Inventardaten');
    }
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.remove('A1B2C3D4E5', item.id)).rejects.toThrow('access denied');
  });
});
