import { Injectable, inject } from '@angular/core';
import { ForestWaypointId, isForestWaypointId } from './forest-waypoints';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';

export interface GameWorld {
  roomId: string;
  name: string;
  description: string;
  startLocation: string;
  campaignScene: CampaignScene;
  sharedMapView: SharedMapView;
  sharedMapViewVersion: string;
  revealedWaypoints: ForestWaypointId[];
}

export type SharedMapView = 'region' | 'detail';

export type CampaignScene =
  | 'tavern'
  | 'forest_edge'
  | 'forest_encounter'
  | 'forest_fork'
  | 'owl_bridge'
  | 'baba_yaga_hut'
  | 'glow_mushrooms'
  | 'campaign_ending';

export const campaignScenes: readonly CampaignScene[] = [
  'tavern',
  'forest_edge',
  'forest_encounter',
  'forest_fork',
  'owl_bridge',
  'baba_yaga_hut',
  'glow_mushrooms',
  'campaign_ending',
];

export function isCampaignScene(value: unknown): value is CampaignScene {
  return campaignScenes.some((scene) => scene === value);
}

function parseWorld(value: unknown): GameWorld {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('roomId' in value) ||
    typeof value.roomId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.roomId) ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    [...value.name].length > 100 ||
    !('description' in value) ||
    typeof value.description !== 'string' ||
    [...value.description].length > 3000 ||
    !('startLocation' in value) ||
    typeof value.startLocation !== 'string' ||
    !value.startLocation.trim() ||
    !('campaignScene' in value) ||
    !isCampaignScene(value.campaignScene) ||
    !('sharedMapView' in value) ||
    (value.sharedMapView !== 'region' && value.sharedMapView !== 'detail') ||
    !('sharedMapViewVersion' in value) ||
    typeof value.sharedMapViewVersion !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value.sharedMapViewVersion,
    ) ||
    !('revealedWaypoints' in value) ||
    !Array.isArray(value.revealedWaypoints) ||
    !value.revealedWaypoints.every(isForestWaypointId)
  ) {
    throw new Error('Ungültige Weltdaten vom Server.');
  }
  return {
    roomId: value.roomId,
    name: value.name,
    description: value.description,
    startLocation: value.startLocation,
    campaignScene: value.campaignScene,
    sharedMapView: value.sharedMapView,
    sharedMapViewVersion: value.sharedMapViewVersion,
    revealedWaypoints: value.revealedWaypoints,
  };
}

@Injectable({ providedIn: 'root' })
export class WorldService {
  private readonly client = inject(SupabaseService).client;
  private nextChannelId = 0;

  async load(roomCode: string): Promise<GameWorld> {
    const { data, error } = await this.client.rpc('get_game_world', { room_code: roomCode });
    if (error) throw error;
    return parseWorld(data);
  }

  async save(roomCode: string, name: string, description: string): Promise<GameWorld> {
    const { data, error } = await this.client.rpc('update_game_world', {
      room_code: roomCode,
      world_name: name.trim(),
      world_description: description,
    });
    if (error) throw error;
    return parseWorld(data);
  }

  async setSharedMapView(roomCode: string, view: SharedMapView): Promise<void> {
    const { error } = await this.client.rpc('set_shared_map_view', {
      room_code: roomCode,
      target_view: view,
    });
    if (error) throw error;
  }

  async revealForestWaypoint(roomCode: string, waypoint: ForestWaypointId): Promise<void> {
    const { error } = await this.client.rpc('reveal_forest_waypoint', {
      room_code: roomCode,
      target_waypoint: waypoint,
    });
    if (error) throw error;
  }

  async coverForestWaypoint(roomCode: string, waypoint: ForestWaypointId): Promise<void> {
    const { error } = await this.client.rpc('cover_forest_waypoint', {
      room_code: roomCode,
      target_waypoint: waypoint,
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
      .channel(`world:${roomId}:${++this.nextChannelId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'game_worlds',
          filter: `room_id=eq.${roomId}`,
        },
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
          if (error) console.error('Welt-Echtzeitverbindung fehlgeschlagen:', error);
          observer.onConnection('disconnected');
        }
      });
    return () => {
      closed = true;
      void this.client
        .removeChannel(channel)
        .then((result) => {
          if (result !== 'ok')
            console.error('Welt-Echtzeitkanal konnte nicht geschlossen werden:', result);
        })
        .catch((error) =>
          console.error('Welt-Echtzeitkanal konnte nicht geschlossen werden:', error),
        );
    };
  }
}
