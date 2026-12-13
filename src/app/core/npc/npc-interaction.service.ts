import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';
import { ParticipantConnection } from '../rooms/participants.service';
import { WorldService } from '../world/world.service';

export interface NpcTopic {
  id: string;
  question: string;
  /** Nur für die Spielleitung. */
  answer?: string;
  released?: boolean;
}

export interface NpcGift {
  id: string;
  name: string;
  quantity: number;
  given: boolean;
}

export interface NpcProfile {
  roomId: string;
  key: string;
  name: string;
  role: string;
  description: string;
  topics: NpcTopic[];
  gifts: NpcGift[];
}

export interface NpcSummary {
  key: string;
  name: string;
  role: string;
}

export interface NpcAnnouncement {
  id: string;
  kind: 'answer' | 'gift' | 'scene';
  /** Fehlt bei Einblendungen aus Szenenzonen. */
  npcKey?: string;
  title: string;
  question?: string;
  text: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(message);
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number, message: string, allowEmpty = false): string {
  if (typeof value !== 'string' || [...value].length > max || (!allowEmpty && !value.trim()))
    throw new Error(message);
  return value;
}

function uuid(value: unknown, message: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error(message);
  return value;
}

export function parseNpcProfile(value: unknown): NpcProfile {
  const message = 'Ungültige NSC-Daten vom Server.';
  const data = record(value, message);
  if (!Array.isArray(data['topics']) || !Array.isArray(data['gifts'])) throw new Error(message);
  return {
    roomId: uuid(data['roomId'], message),
    key: text(data['key'], 80, message),
    name: text(data['name'], 80, message),
    role: text(data['role'], 80, message, true),
    description: text(data['description'], 600, message, true),
    topics: data['topics'].map((item): NpcTopic => {
      const topic = record(item, message);
      const parsed: NpcTopic = {
        id: uuid(topic['id'], message),
        question: text(topic['question'], 120, message),
      };
      if ('answer' in topic) parsed.answer = text(topic['answer'], 600, message);
      if ('released' in topic) {
        if (typeof topic['released'] !== 'boolean') throw new Error(message);
        parsed.released = topic['released'];
      }
      return parsed;
    }),
    gifts: data['gifts'].map((item): NpcGift => {
      const gift = record(item, message);
      const quantity = gift['quantity'];
      if (
        typeof quantity !== 'number' ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 99 ||
        typeof gift['given'] !== 'boolean'
      )
        throw new Error(message);
      return {
        id: uuid(gift['id'], message),
        name: text(gift['name'], 80, message),
        quantity,
        given: gift['given'],
      };
    }),
  };
}

export function parseNpcAnnouncement(value: unknown): NpcAnnouncement | null {
  if (value === null) return null;
  const message = 'Ungültige NSC-Einblendung vom Server.';
  const data = record(value, message);
  if (data['kind'] !== 'answer' && data['kind'] !== 'gift' && data['kind'] !== 'scene')
    throw new Error(message);
  const parsed: NpcAnnouncement = {
    id: uuid(data['id'], message),
    kind: data['kind'],
    title: text(data['title'], 80, message),
    text: text(data['text'], 700, message),
  };
  if (data['kind'] !== 'scene') parsed.npcKey = text(data['npcKey'], 80, message);
  if (data['question'] !== undefined) parsed.question = text(data['question'], 120, message);
  return parsed;
}

@Injectable({ providedIn: 'root' })
export class NpcInteractionService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  watch(
    roomId: string,
    observer: { onChange(): void; onConnection(status: ParticipantConnection): void },
  ): Promise<() => void> {
    return this.worlds.watch(roomId, observer);
  }

  async profile(code: string, key: string): Promise<NpcProfile> {
    const { data, error } = await this.client.rpc('get_npc_profile', {
      room_code: code,
      target_npc: key,
    });
    if (error) throw error;
    return parseNpcProfile(data);
  }

  async list(code: string): Promise<{ roomId: string; npcs: NpcSummary[] }> {
    const { data, error } = await this.client.rpc('list_npc_profiles', { room_code: code });
    if (error) throw error;
    const message = 'Ungültige NSC-Liste vom Server.';
    const result = record(data, message);
    if (!Array.isArray(result['npcs'])) throw new Error(message);
    return {
      roomId: uuid(result['roomId'], message),
      npcs: result['npcs'].map((item) => {
        const npc = record(item, message);
        return {
          key: text(npc['key'], 80, message),
          name: text(npc['name'], 80, message),
          role: text(npc['role'], 80, message, true),
        };
      }),
    };
  }

  async announcement(code: string): Promise<{ roomId: string; announcement: NpcAnnouncement | null }> {
    const { data, error } = await this.client.rpc('get_npc_announcement', { room_code: code });
    if (error) throw error;
    const result = record(data, 'Ungültige NSC-Einblendung vom Server.');
    return {
      roomId: uuid(result['roomId'], 'Ungültige NSC-Einblendung vom Server.'),
      announcement: parseNpcAnnouncement(result['announcement'] ?? null),
    };
  }

  async ask(code: string, topicId: string): Promise<void> {
    const { error } = await this.client.rpc('ask_npc_topic', {
      room_code: code,
      topic_id: topicId,
    });
    if (error) throw error;
  }

  async clearAnnouncement(code: string): Promise<void> {
    const { error } = await this.client.rpc('clear_npc_announcement', { room_code: code });
    if (error) throw error;
  }

  async saveProfile(code: string, key: string, role: string, description: string): Promise<void> {
    const { error } = await this.client.rpc('save_npc_profile', {
      room_code: code,
      target_npc: key,
      new_role: role,
      new_description: description,
    });
    if (error) throw error;
  }

  async saveTopic(
    code: string,
    key: string,
    topicId: string | null,
    question: string,
    answer: string,
    released: boolean,
  ): Promise<void> {
    const { error } = await this.client.rpc('save_npc_topic', {
      room_code: code,
      target_npc: key,
      topic_id: topicId,
      topic_question: question,
      topic_answer: answer,
      topic_released: released,
    });
    if (error) throw error;
  }

  async setTopicReleased(code: string, topicId: string, released: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_npc_topic_released', {
      room_code: code,
      topic_id: topicId,
      topic_released: released,
    });
    if (error) throw error;
  }

  async deleteTopic(code: string, topicId: string): Promise<void> {
    const { error } = await this.client.rpc('delete_npc_topic', {
      room_code: code,
      topic_id: topicId,
    });
    if (error) throw error;
  }

  async saveGift(
    code: string,
    key: string,
    giftId: string | null,
    name: string,
    quantity: number,
  ): Promise<void> {
    const { error } = await this.client.rpc('save_npc_gift', {
      room_code: code,
      target_npc: key,
      gift_id: giftId,
      gift_name: name,
      gift_quantity: quantity,
    });
    if (error) throw error;
  }

  async deleteGift(code: string, giftId: string): Promise<void> {
    const { error } = await this.client.rpc('delete_npc_gift', {
      room_code: code,
      gift_id: giftId,
    });
    if (error) throw error;
  }

  async give(code: string, giftId: string, playerId: string): Promise<void> {
    const { error } = await this.client.rpc('give_npc_gift', {
      room_code: code,
      gift_id: giftId,
      target_player: playerId,
    });
    if (error) throw error;
  }
}
