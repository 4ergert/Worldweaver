import { TestBed } from '@angular/core/testing';
import { QuestJournalService } from './quest-journal.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

describe('QuestJournalService', () => {
  const rpc = vi.fn();
  const roomId = 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f';
  const quest = { id: 'find-leni', title: 'Finde Leni', description: '', completed: false, automatic: true };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: { client: { rpc } } },
        { provide: WorldService, useValue: { watch: vi.fn() } },
      ],
    });
  });

  it('lädt die Quests und übermittelt Änderungen an die geschützten RPCs', async () => {
    const service = TestBed.inject(QuestJournalService);
    rpc.mockResolvedValueOnce({ data: { roomId, quests: [quest] }, error: null });
    await expect(service.load('CODE')).resolves.toEqual({ roomId, quests: [quest] });
    rpc.mockResolvedValueOnce({ error: null });
    await service.save('CODE', null, ' Titel ', 'Text', false);
    expect(rpc).toHaveBeenLastCalledWith('save_game_quest', {
      room_code: 'CODE', quest_id: null, quest_title: 'Titel', quest_description: 'Text', quest_completed: false,
    });
    rpc.mockResolvedValueOnce({ error: null });
    await service.remove('CODE', 'quest-id');
    expect(rpc).toHaveBeenLastCalledWith('delete_game_quest', { room_code: 'CODE', quest_id: 'quest-id' });
  });

  it('weist ungültige Antworten zurück und gibt Serverfehler weiter', async () => {
    const service = TestBed.inject(QuestJournalService);
    for (const invalid of [{ ...quest, completed: 'yes' }, { ...quest, title: ' ' }, { ...quest, description: 'x'.repeat(1001) }]) {
      rpc.mockResolvedValueOnce({ data: { roomId, quests: [invalid] }, error: null });
      await expect(service.load('CODE')).rejects.toThrow('Ungültige Quest');
    }
    rpc.mockResolvedValueOnce({ error: new Error('access denied') });
    await expect(service.save('CODE', null, 'Test', '', false)).rejects.toThrow('access denied');
  });
});
