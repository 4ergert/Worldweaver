import { Injectable, inject } from '@angular/core';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

export type GlowMushroomId = 1 | 2 | 3;

export const glowMushroomPositions: Record<GlowMushroomId, { x: number; y: number }> = {
  1: { x: 20, y: 49 },
  2: { x: 78, y: 54 },
  3: { x: 50, y: 17 },
};

export interface GlowMushroom {
  id: GlowMushroomId;
  visible: boolean;
  collected: boolean;
}

function isMushroom(value: unknown): value is GlowMushroom {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    (value.id === 1 || value.id === 2 || value.id === 3) &&
    'visible' in value &&
    typeof value.visible === 'boolean' &&
    'collected' in value &&
    typeof value.collected === 'boolean'
  );
}

@Injectable({ providedIn: 'root' })
export class GlowMushroomsService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  watch(
    roomId: string,
    observer: { onChange(): void; onConnection(status: ParticipantConnection): void },
  ): Promise<() => void> {
    return this.worlds.watch(roomId, observer);
  }

  async load(code: string, includeHidden: boolean): Promise<GlowMushroom[]> {
    const { data, error } = await this.client.rpc('get_glow_mushrooms', {
      room_code: code,
      include_hidden: includeHidden,
    });
    if (error) throw error;
    if (
      !Array.isArray(data) ||
      !data.every(isMushroom) ||
      (includeHidden ? data.length !== 3 : data.length < 2 || data.length > 3) ||
      new Set(data.map((mushroom) => mushroom.id)).size !== data.length ||
      !data.some((mushroom) => mushroom.id === 1 && mushroom.visible) ||
      !data.some((mushroom) => mushroom.id === 2 && mushroom.visible) ||
      (!includeHidden && data.some((mushroom) => !mushroom.visible))
    ) {
      throw new Error('Ungültige Glühpilzdaten vom Server.');
    }
    return data;
  }

  async setCollected(code: string, id: GlowMushroomId, collected: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_glow_mushroom_collected', {
      room_code: code,
      target_mushroom: id,
      target_collected: collected,
    });
    if (error) throw error;
  }

  async setThirdVisible(code: string, visible: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_third_glow_mushroom_visible', {
      room_code: code,
      target_visible: visible,
    });
    if (error) throw error;
  }
}
