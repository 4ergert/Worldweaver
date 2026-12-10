import { Injectable, inject } from '@angular/core';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

export type OwlBridgeField = 'riddle' | 'hint' | 'open';

export interface OwlBridge {
  riddle: string | null;
  hint: string | null;
  open: boolean;
}

@Injectable({ providedIn: 'root' })
export class OwlBridgeService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  watch(
    roomId: string,
    observer: { onChange(): void; onConnection(status: ParticipantConnection): void },
  ): Promise<() => void> {
    return this.worlds.watch(roomId, observer);
  }

  async load(code: string): Promise<OwlBridge> {
    const { data, error } = await this.client.rpc('get_owl_bridge', { room_code: code });
    if (error) throw error;
    if (
      typeof data !== 'object' ||
      data === null ||
      !('riddle' in data) ||
      !(data.riddle === null || (typeof data.riddle === 'string' && data.riddle.trim())) ||
      !('hint' in data) ||
      !(data.hint === null || (typeof data.hint === 'string' && data.hint.trim())) ||
      !('open' in data) ||
      typeof data.open !== 'boolean'
    ) {
      throw new Error('Ungültige Steinbrückendaten vom Server.');
    }
    return { riddle: data.riddle, hint: data.hint, open: data.open };
  }

  async setState(code: string, field: OwlBridgeField, value: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_owl_bridge_state', {
      room_code: code,
      target_field: field,
      target_value: value,
    });
    if (error) throw error;
  }
}
