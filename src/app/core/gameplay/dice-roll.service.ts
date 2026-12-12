import { Injectable, inject } from '@angular/core';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

export const DICE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
export type DieSides = (typeof DICE_SIDES)[number];

export interface DiceRoll {
  id: string;
  playerName: string;
  sides: DieSides;
  value: number;
}

export interface DiceState {
  roomId: string;
  roll: DiceRoll | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isDieSides(value: unknown): value is DieSides {
  return DICE_SIDES.some((die) => die === value);
}

function parseRoll(value: unknown): DiceRoll {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !UUID.test(value.id) ||
    !('playerName' in value) ||
    typeof value.playerName !== 'string' ||
    !value.playerName.trim() ||
    [...value.playerName].length > 40 ||
    !('sides' in value) ||
    !isDieSides(value.sides) ||
    !('value' in value) ||
    typeof value.value !== 'number' ||
    !Number.isInteger(value.value) ||
    value.value < 1 ||
    value.value > value.sides
  )
    throw new Error('Ungültiger Würfelwurf vom Server.');
  return { id: value.id, playerName: value.playerName, sides: value.sides, value: value.value };
}

@Injectable({ providedIn: 'root' })
export class DiceRollService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  async load(code: string): Promise<DiceState> {
    const { data, error } = await this.client.rpc('get_latest_dice_roll', { room_code: code });
    if (error) throw error;
    if (
      typeof data !== 'object' ||
      data === null ||
      !('roomId' in data) ||
      typeof data.roomId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.roomId) ||
      !('roll' in data)
    )
      throw new Error('Ungültiger Würfelstatus vom Server.');
    return { roomId: data.roomId, roll: data.roll === null ? null : parseRoll(data.roll) };
  }

  watch(
    roomId: string,
    observer: {
      onChange(): void;
      onConnection(status: ParticipantConnection): void;
    },
  ): Promise<() => void> {
    return this.worlds.watch(roomId, observer);
  }

  async roll(code: string, sides: DieSides): Promise<void> {
    const { error } = await this.client.rpc('roll_group_die', {
      room_code: code,
      target_sides: sides,
    });
    if (error) throw error;
  }
}
