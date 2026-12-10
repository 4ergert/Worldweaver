import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';
import { CampaignScene, isCampaignScene } from '../world/world.service';

export interface DmScene {
  scene: CampaignScene;
  notes: string;
}

function parseScene(value: unknown): DmScene {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('scene' in value) ||
    !isCampaignScene(value.scene) ||
    !('notes' in value) ||
    typeof value.notes !== 'string' ||
    !value.notes.trim()
  ) {
    throw new Error('Ungültige Kampagnendaten vom Server.');
  }
  return { scene: value.scene, notes: value.notes };
}

@Injectable({ providedIn: 'root' })
export class CampaignService {
  private readonly client = inject(SupabaseService).client;

  async load(roomCode: string): Promise<DmScene> {
    const { data, error } = await this.client.rpc('get_campaign_scene_dm', { room_code: roomCode });
    if (error) throw error;
    return parseScene(data);
  }

  async move(roomCode: string, scene: CampaignScene): Promise<DmScene> {
    const { data, error } = await this.client.rpc('set_campaign_scene', {
      room_code: roomCode,
      target_scene: scene,
    });
    if (error) throw error;
    return parseScene(data);
  }
}
