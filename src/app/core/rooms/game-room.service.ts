import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';

export type RoomRole = 'dm' | 'player';
export type GameRoom =
  | { code: string; role: 'dm'; name: string }
  | { code: string; role: 'player'; name: string; displayName: string };

function parseRoom(value: unknown): GameRoom {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('code' in value) ||
    typeof value.code !== 'string' ||
    !/^[0-9A-F]{10}$/.test(value.code) ||
    !('role' in value) ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    [...value.name].length > 60
  ) {
    throw new Error('Ungültige Raumdaten vom Server.');
  }
  if (value.role === 'dm') return { code: value.code, role: 'dm', name: value.name };
  if (value.role === 'player' && 'displayName' in value && typeof value.displayName === 'string') {
    return { code: value.code, role: 'player', name: value.name, displayName: value.displayName };
  }
  throw new Error('Ungültige Raumdaten vom Server.');
}

@Injectable({ providedIn: 'root' })
export class GameRoomService {
  private readonly client = inject(SupabaseService).client;

  private async ensureSession(): Promise<void> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (data.session) return;

    const result = await this.client.auth.signInAnonymously();
    if (result.error) throw result.error;
    if (!result.data.session) throw new Error('Keine Sitzung erhalten.');
  }

  async listRooms(role: RoomRole): Promise<GameRoom[]> {
    const { data: sessionData, error: sessionError } = await this.client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) return [];
    const { data, error } = await this.client.rpc('list_my_game_rooms', { requested_role: role });
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('Ungültige Gruppenliste vom Server.');
    return data.map((value: unknown) => {
      const room = parseRoom(value);
      if (room.role !== role) throw new Error('Unerwartete Raumrolle vom Server.');
      return room;
    });
  }

  selectedRoom(role: RoomRole, rooms: GameRoom[]): GameRoom | null {
    const selected = sessionStorage.getItem(`worldweaver-room-${role}`);
    return rooms.find((room) => room.code === selected) ?? rooms[0] ?? null;
  }

  rememberRoom(room: GameRoom): void {
    sessionStorage.setItem(`worldweaver-room-${room.role}`, room.code);
    sessionStorage.setItem('worldweaver-world-room', room.code);
  }

  selectedWorldRoom(rooms: GameRoom[]): GameRoom | null {
    const selected = sessionStorage.getItem('worldweaver-world-room');
    return rooms.find((room) => room.code === selected) ?? rooms[0] ?? null;
  }

  async createRoom(name: string): Promise<GameRoom> {
    await this.ensureSession();
    const { data, error } = await this.client.rpc('create_named_game_room', {
      group_name: name.trim(),
    });
    if (error) throw error;
    const room = parseRoom(data);
    if (room.role !== 'dm') throw new Error('Unerwartete Raumrolle vom Server.');
    return room;
  }

  async joinRoom(code: string, displayName: string): Promise<GameRoom> {
    await this.ensureSession();
    const { data, error } = await this.client.rpc('join_game_room', {
      room_code: code.trim().toUpperCase(),
      player_name: displayName.trim(),
    });
    if (error) throw error;
    const room = parseRoom(data);
    if (room.role !== 'player') throw new Error('Unerwartete Raumrolle vom Server.');
    return room;
  }
}
