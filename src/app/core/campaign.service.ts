import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { CampaignScene } from './world.service';

export interface DmScene {
  scene: CampaignScene;
  notes: string;
}

function parseScene(value: unknown): DmScene {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('scene' in value) ||
    (value.scene !== 'tavern' && value.scene !== 'forest_edge') ||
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
