import { TestBed } from '@angular/core/testing';
import { CharacterNotesService } from './character-notes.service';
import { SupabaseService } from '../auth/supabase.service';

describe('CharacterNotesService', () => {
  const rpc = vi.fn();
  const version = '1c2796b3-7168-4daf-a832-7cf8e8d9ea1b';

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseService, useValue: { client: { rpc } } }],
    });
  });

  it('lädt und speichert persönliche Notizen für die gewählte Gruppe', async () => {
    const service = TestBed.inject(CharacterNotesService);
    rpc.mockResolvedValueOnce({ data: { text: '', version }, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual({ text: '', version });
    expect(rpc).toHaveBeenLastCalledWith('get_my_character_notes', { room_code: 'A1B2C3D4E5' });
    rpc.mockResolvedValueOnce({ data: { text: 'Zeile 1\nZeile 2', version }, error: null });
    await expect(service.save('A1B2C3D4E5', 'Zeile 1\nZeile 2', version)).resolves.toEqual({
      text: 'Zeile 1\nZeile 2',
      version,
    });
    expect(rpc).toHaveBeenLastCalledWith('save_my_character_notes', {
      room_code: 'A1B2C3D4E5',
      note_text: 'Zeile 1\nZeile 2',
      expected_version: version,
    });
  });

  it('weist ungültige Antworten zurück und gibt Fehler weiter', async () => {
    const service = TestBed.inject(CharacterNotesService);
    for (const data of [
      { text: 10, version },
      { text: '', version: 'ungültig' },
      { text: 'a'.repeat(5001), version },
    ]) {
      rpc.mockResolvedValueOnce({ data, error: null });
      await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Notizdaten');
    }
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.save('A1B2C3D4E5', '', version)).rejects.toThrow('access denied');
  });
});
