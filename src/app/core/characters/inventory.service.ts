import { Injectable, inject } from '@angular/core';
import { ParticipantConnection } from '../rooms/participants.service';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from '../world/world.service';

export interface InventoryItem {
  id: string;
  name: string;
  quantity: number;
  mushroomId: 1 | 2 | 3 | null;
}

export interface Inventory {
  roomId: string;
  items: InventoryItem[];
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseInventoryItems(value: unknown): InventoryItem[] {
  if (!Array.isArray(value)) throw new Error('Ungültige Inventardaten vom Server.');
  const items = value.map((item: unknown): InventoryItem => {
    if (
      typeof item !== 'object' ||
      item === null ||
      !('id' in item) ||
      typeof item.id !== 'string' ||
      !uuid.test(item.id) ||
      !('name' in item) ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      [...item.name].length > 80 ||
      !('quantity' in item) ||
      typeof item.quantity !== 'number' ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 9999 ||
      !('mushroomId' in item) ||
      !(
        item.mushroomId === null ||
        item.mushroomId === 1 ||
        item.mushroomId === 2 ||
        item.mushroomId === 3
      ) ||
      (item.mushroomId !== null && (item.name !== 'Glühpilz' || item.quantity !== 1))
    )
      throw new Error('Ungültige Inventardaten vom Server.');
    return {
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      mushroomId: item.mushroomId,
    };
  });
  if (new Set(items.map((item) => item.id)).size !== items.length)
    throw new Error('Ungültige Inventardaten vom Server.');
  return items;
}

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly client = inject(SupabaseService).client;
  private readonly worlds = inject(WorldService);

  async load(code: string): Promise<Inventory> {
    const { data, error } = await this.client.rpc('get_my_inventory', { room_code: code });
    if (error) throw error;
    if (
      typeof data !== 'object' ||
      data === null ||
      !('roomId' in data) ||
      typeof data.roomId !== 'string' ||
      !uuid.test(data.roomId) ||
      !('items' in data)
    )
      throw new Error('Ungültige Inventardaten vom Server.');
    return { roomId: data.roomId, items: parseInventoryItems(data.items) };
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

  async save(code: string, id: string | null, name: string, quantity: number): Promise<void> {
    const { error } = await this.client.rpc('save_inventory_item', {
      room_code: code,
      item_id: id,
      item_name: name.trim(),
      item_quantity: quantity,
    });
    if (error) throw error;
  }

  async remove(code: string, id: string): Promise<void> {
    const { error } = await this.client.rpc('delete_inventory_item', {
      room_code: code,
      item_id: id,
    });
    if (error) throw error;
  }
}
