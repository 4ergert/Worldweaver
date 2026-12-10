import { TestBed } from '@angular/core/testing';
import { ForestForkService } from './forest-fork.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

describe('ForestForkService', () => {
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

  it('lädt nur freigegebene Hinweise und validiert die Antwort', async () => {
    const service = TestBed.inject(ForestForkService);
    const state = { selectedPath: 'wide', hints: [{ path: 'narrow', text: 'Ein Reh.' }] };
    rpc.mockResolvedValueOnce({ data: state, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual(state);
    expect(rpc).toHaveBeenCalledWith('get_forest_fork', { room_code: 'A1B2C3D4E5' });
    for (const invalid of [
      { selectedPath: 'unknown', hints: [] },
      { selectedPath: null, hints: [{ path: 'wide', text: '' }] },
      { selectedPath: null, hints: [{ path: 'unknown', text: 'Hinweis' }] },
    ]) {
      rpc.mockResolvedValueOnce({ data: invalid, error: null });
      await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Weggabelungsdaten');
    }
  });

  it('sendet Auswahl und Freigabe an die geschützten Funktionen und meldet Fehler', async () => {
    const service = TestBed.inject(ForestForkService);
    rpc.mockResolvedValue({ error: null });
    await service.select('A1B2C3D4E5', 'overgrown');
    expect(rpc).toHaveBeenCalledWith('select_forest_fork_path', {
      room_code: 'A1B2C3D4E5',
      target_path: 'overgrown',
    });
    await service.setHintVisible('A1B2C3D4E5', 'narrow', true);
    expect(rpc).toHaveBeenCalledWith('set_forest_fork_hint', {
      room_code: 'A1B2C3D4E5',
      target_path: 'narrow',
      target_visible: true,
    });
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.setHintVisible('A1B2C3D4E5', 'wide', true)).rejects.toThrow(
      'access denied',
    );
  });
});
