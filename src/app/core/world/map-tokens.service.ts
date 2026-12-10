import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';
import { ParticipantConnection } from '../rooms/participants.service';

export type TokenMap =
  | 'tavern'
  | 'hut'
  | 'forest_edge'
  | 'forest_encounter'
  | 'forest_fork'
  | 'owl_bridge'
  | 'glow_mushrooms';

export interface MapToken {
  userId: string;
  name: string;
  x: number;
  y: number;
}

@Injectable({ providedIn: 'root' })
export class MapTokensService {
  private readonly client = inject(SupabaseService).client;
  private nextChannelId = 0;

  async load(roomId: string, map: TokenMap): Promise<MapToken[]> {
    const { data, error } = await this.client
      .from('game_map_tokens')
      .select('user_id, display_name, x, y')
      .eq('room_id', roomId)
      .eq('map_id', map)
      .eq('active', true)
      .order('user_id');
    if (error) throw error;
    if (
      !Array.isArray(data) ||
      data.some(
        (row) =>
          typeof row.user_id !== 'string' ||
          typeof row.display_name !== 'string' ||
          !row.display_name.trim() ||
          typeof row.x !== 'number' ||
          !Number.isFinite(row.x) ||
          row.x < 5 ||
          row.x > 95 ||
          typeof row.y !== 'number' ||
          !Number.isFinite(row.y) ||
          row.y < 5 ||
          row.y > 95,
      )
    ) {
      throw new Error('Ungültige Figurenpositionen vom Server.');
    }
    return data.map((row) => ({
      userId: row.user_id,
      name: row.display_name,
      x: row.x,
      y: row.y,
    }));
  }

  async move(code: string, map: TokenMap, userId: string, x: number, y: number): Promise<void> {
    const { error } = await this.client.rpc('move_game_map_token', {
      room_code: code,
      target_user: userId,
      target_map: map,
      target_x: x,
      target_y: y,
    });
    if (error) throw error;
  }

  async watch(
    roomId: string,
    observer: { onChange(): void; onConnection(status: ParticipantConnection): void },
  ): Promise<() => void> {
    await this.client.realtime.setAuth();
    let closed = false;
    observer.onConnection('connecting');
    const channel = this.client
      .channel(`map-tokens:${roomId}:${++this.nextChannelId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_map_tokens', filter: `room_id=eq.${roomId}` },
        () => {
          if (!closed) observer.onChange();
        },
      )
      .subscribe((status, error) => {
        if (closed) return;
        if (status === 'SUBSCRIBED') {
          observer.onConnection('connected');
          observer.onChange();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (error) console.error('Figuren-Echtzeitverbindung fehlgeschlagen:', error);
          observer.onConnection('disconnected');
        }
      });
    return () => {
      closed = true;
      void this.client.removeChannel(channel).then(
        (result) => {
          if (result !== 'ok')
            console.error('Figurenkanal konnte nicht geschlossen werden:', result);
        },
        (error) => console.error('Figurenkanal konnte nicht geschlossen werden:', error),
      );
    };
  }
}
