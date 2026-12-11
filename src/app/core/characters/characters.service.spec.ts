import { TestBed } from '@angular/core/testing';
import { CharactersService } from './characters.service';
import { SupabaseService } from '../auth/supabase.service';

describe('CharactersService', () => {
  const rpc = vi.fn();
  const character = {
    name: 'Lira',
    species: 'Gnom',
    characterClass: 'Barde',
    level: 1,
    hpCurrent: 0,
    hpMax: 100,
    strength: 0,
    dexterity: 100,
    constitution: null,
    intelligence: 10,
    wisdom: 12,
    charisma: 15,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseService, useValue: { client: { rpc } } }],
    });
  });

  it('lädt und speichert den Charakter im ausgewählten Raum', async () => {
    const service = TestBed.inject(CharactersService);
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toBeNull();
    rpc.mockResolvedValueOnce({ data: character, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual(character);
    rpc.mockResolvedValueOnce({ error: null });
    await service.save('A1B2C3D4E5', { ...character, name: ' Lira ' });
    expect(rpc).toHaveBeenLastCalledWith('save_my_character_details', {
      room_code: 'A1B2C3D4E5',
      character_name: 'Lira',
      target_species: 'Gnom',
      target_class: 'Barde',
      target_hp_current: 0,
      target_hp_max: 100,
      target_strength: 0,
      target_dexterity: 100,
      target_constitution: null,
      target_intelligence: 10,
      target_wisdom: 12,
      target_charisma: 15,
    });
  });

  it('weist ungültige Werte und aktuelle Lebenspunkte über dem Maximum zurück', async () => {
    const service = TestBed.inject(CharactersService);
    for (const changes of [
      { strength: -1 },
      { dexterity: 101 },
      { charisma: 1.5 },
      { hpMax: 0 },
      { hpCurrent: 21, hpMax: 20 },
      { hpCurrent: '0' },
      { level: 0 },
      { level: 21 },
      { level: undefined },
    ]) {
      rpc.mockResolvedValueOnce({ data: { ...character, ...changes }, error: null });
      await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Charakterdaten');
    }
  });

  it('validiert die DM-Liste und gibt Fehler weiter', async () => {
    const service = TestBed.inject(CharactersService);
    const inventory = [
      { id: '1c2796b3-7168-4daf-a832-7cf8e8d9ea1b', name: 'Glühpilz', quantity: 1, mushroomId: 1 },
    ];
    rpc.mockResolvedValueOnce({
      data: [{ ...character, playerId: 'user-1', playerName: 'Ada', inventory }],
      error: null,
    });
    await expect(service.loadForDm('A1B2C3D4E5')).resolves.toEqual([
      { ...character, playerId: 'user-1', playerName: 'Ada', inventory },
    ]);
    rpc.mockResolvedValueOnce({
      data: [{ ...character, species: 'Unbekannt', playerId: 'user-1', playerName: 'Ada' }],
      error: null,
    });
    await expect(service.loadForDm('A1B2C3D4E5')).rejects.toThrow('Ungültige Charakterdaten');
    rpc.mockResolvedValueOnce({ data: null, error: new Error('access denied') });
    await expect(service.load('A1B2C3D4E5')).rejects.toThrow('access denied');
  });

  it('setzt die Stufe eines Charakters über die Spielleitung', async () => {
    const service = TestBed.inject(CharactersService);
    rpc.mockResolvedValueOnce({ error: null });
    await service.setLevel('A1B2C3D4E5', 'user-1', 3);
    expect(rpc).toHaveBeenLastCalledWith('set_character_level', {
      room_code: 'A1B2C3D4E5',
      target_player: 'user-1',
      target_level: 3,
    });
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.setLevel('A1B2C3D4E5', 'user-1', 3)).rejects.toThrow('access denied');
  });
});
