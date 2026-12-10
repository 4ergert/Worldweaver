import { Injectable, inject } from '@angular/core';
import { TokenMap } from './map-tokens.service';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from './world.service';

export interface NpcToken {
  key: string;
  name: string;
  visible: boolean;
  x: number;
  y: number;
}

@Injectable({ providedIn: 'root' })
export class NpcTokensService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  watch(
    roomId: string,
    observer: { onChange(): void; onConnection(status: ParticipantConnection): void },
  ): Promise<() => void> {
    return this.worlds.watch(roomId, observer);
  }

  async load(roomId: string, map: TokenMap, visibleOnly: boolean): Promise<NpcToken[]> {
    let query = this.client
      .from('game_npc_tokens')
      .select('npc_key, display_name, visible, x, y')
      .eq('room_id', roomId)
      .eq('map_id', map);
    if (visibleOnly) query = query.eq('visible', true);
    const { data, error } = await query.order('npc_key');
    if (error) throw error;
    if (
      !Array.isArray(data) ||
      data.some(
        (row) =>
          typeof row.npc_key !== 'string' ||
          !row.npc_key.trim() ||
          typeof row.display_name !== 'string' ||
          !row.display_name.trim() ||
          typeof row.visible !== 'boolean' ||
          typeof row.x !== 'number' ||
          !Number.isFinite(row.x) ||
          row.x < 5 ||
          row.x > 95 ||
          typeof row.y !== 'number' ||
          !Number.isFinite(row.y) ||
          row.y < 5 ||
          row.y > 95 ||
          (visibleOnly && !row.visible),
      )
    ) {
      throw new Error('Ungültige NSC-Figuren vom Server.');
    }
    return data.map((row) => ({
      key: row.npc_key,
      name: row.display_name,
      visible: row.visible,
      x: row.x,
      y: row.y,
    }));
  }

  async move(code: string, map: TokenMap, key: string, x: number, y: number): Promise<void> {
    const { error } = await this.client.rpc('move_game_npc_token', {
      room_code: code,
      target_map: map,
      target_npc: key,
      target_x: x,
      target_y: y,
    });
    if (error) throw error;
  }

  async setVisible(code: string, map: TokenMap, key: string, visible: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_game_npc_visibility', {
      room_code: code,
      target_map: map,
      target_npc: key,
      target_visible: visible,
    });
    if (error) throw error;
  }
}
