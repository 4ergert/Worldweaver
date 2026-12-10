import { Injectable, inject } from '@angular/core';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

export interface Quest {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  automatic: boolean;
}

export interface QuestJournal {
  roomId: string;
  quests: Quest[];
}

function parseQuest(value: unknown): Quest {
  if (
    typeof value !== 'object' || value === null ||
    !('id' in value) || typeof value.id !== 'string' || !value.id ||
    !('title' in value) || typeof value.title !== 'string' || !value.title.trim() ||
    [...value.title].length > 100 ||
    !('description' in value) || typeof value.description !== 'string' ||
    [...value.description].length > 1000 ||
    !('completed' in value) || typeof value.completed !== 'boolean' ||
    !('automatic' in value) || typeof value.automatic !== 'boolean'
  ) throw new Error('Ungültige Quest vom Server.');
  return {
    id: value.id, title: value.title, description: value.description,
    completed: value.completed, automatic: value.automatic,
  };
}

@Injectable({ providedIn: 'root' })
export class QuestJournalService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  async load(code: string): Promise<QuestJournal> {
    const { data, error } = await this.client.rpc('get_quest_journal', { room_code: code });
    if (error) throw error;
    if (
      typeof data !== 'object' || data === null ||
      !('roomId' in data) || typeof data.roomId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.roomId) ||
      !('quests' in data) || !Array.isArray(data.quests)
    ) throw new Error('Ungültiges Questtagebuch vom Server.');
    return { roomId: data.roomId, quests: data.quests.map(parseQuest) };
  }

  watch(roomId: string, observer: {
    onChange(): void;
    onConnection(status: ParticipantConnection): void;
  }): Promise<() => void> {
    return this.worlds.watch(roomId, observer);
  }

  async save(code: string, id: string | null, title: string, description: string, completed: boolean): Promise<void> {
    const { error } = await this.client.rpc('save_game_quest', {
      room_code: code, quest_id: id, quest_title: title.trim(),
      quest_description: description, quest_completed: completed,
    });
    if (error) throw error;
  }

  async remove(code: string, id: string): Promise<void> {
    const { error } = await this.client.rpc('delete_game_quest', { room_code: code, quest_id: id });
    if (error) throw error;
  }
}
