import { Injectable, inject } from '@angular/core';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

export type ForestPathId = 'wide' | 'narrow' | 'overgrown';

export const forestPaths: readonly { id: ForestPathId; name: string; x: number; y: number }[] = [
  { id: 'wide', name: 'Breiter Weg', x: 25, y: 35 },
  { id: 'narrow', name: 'Schmaler Weg', x: 52, y: 31 },
  { id: 'overgrown', name: 'Überwucherter Weg', x: 82, y: 39 },
];

export interface ForestFork {
  selectedPath: ForestPathId | null;
  hints: { path: ForestPathId; text: string }[];
}

function isForestPath(value: unknown): value is ForestPathId {
  return forestPaths.some((path) => path.id === value);
}

@Injectable({ providedIn: 'root' })
export class ForestForkService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  watch(
    roomId: string,
    observer: { onChange(): void; onConnection(status: ParticipantConnection): void },
  ): Promise<() => void> {
    return this.worlds.watch(roomId, observer);
  }

  async load(code: string): Promise<ForestFork> {
    const { data, error } = await this.client.rpc('get_forest_fork', { room_code: code });
    if (error) throw error;
    if (
      typeof data !== 'object' ||
      data === null ||
      !('selectedPath' in data) ||
      (data.selectedPath !== null && !isForestPath(data.selectedPath)) ||
      !('hints' in data) ||
      !Array.isArray(data.hints) ||
      data.hints.some(
        (hint: unknown) =>
          typeof hint !== 'object' ||
          hint === null ||
          !('path' in hint) ||
          !isForestPath(hint.path) ||
          !('text' in hint) ||
          typeof hint.text !== 'string' ||
          !hint.text.trim(),
      )
    ) {
      throw new Error('Ungültige Weggabelungsdaten vom Server.');
    }
    return { selectedPath: data.selectedPath, hints: data.hints };
  }

  async select(code: string, path: ForestPathId): Promise<void> {
    const { error } = await this.client.rpc('select_forest_fork_path', {
      room_code: code,
      target_path: path,
    });
    if (error) throw error;
  }

  async setHintVisible(code: string, path: ForestPathId, visible: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_forest_fork_hint', {
      room_code: code,
      target_path: path,
      target_visible: visible,
    });
    if (error) throw error;
  }
}
