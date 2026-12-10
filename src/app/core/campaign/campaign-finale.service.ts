import { Injectable, inject } from '@angular/core';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

export interface CampaignFinale {
  text: string | null;
}

@Injectable({ providedIn: 'root' })
export class CampaignFinaleService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  watch(
    roomId: string,
    observer: { onChange(): void; onConnection(status: ParticipantConnection): void },
  ): Promise<() => void> {
    return this.worlds.watch(roomId, observer);
  }

  async load(code: string): Promise<CampaignFinale> {
    const { data, error } = await this.client.rpc('get_campaign_finale', { room_code: code });
    if (error) throw error;
    if (
      typeof data !== 'object' ||
      data === null ||
      !('text' in data) ||
      !(data.text === null || (typeof data.text === 'string' && data.text.trim()))
    ) {
      throw new Error('Ungültige Abschlussdaten vom Server.');
    }
    return { text: data.text };
  }

  async setVisible(code: string, visible: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_campaign_finale_visible', {
      room_code: code,
      target_visible: visible,
    });
    if (error) throw error;
  }
}
