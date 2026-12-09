import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

export type RoomRole = 'dm' | 'player';
export type GameRoom =
  | { code: string; role: 'dm' }
  | { code: string; role: 'player'; displayName: string };

function parseRoom(value: unknown): GameRoom {
  if (typeof value !== 'object' || value === null || !('code' in value) ||
      typeof value.code !== 'string' || !/^[0-9A-F]{10}$/.test(value.code) || !('role' in value)) {
    throw new Error('Ungültige Raumdaten vom Server.');
  }
  if (value.role === 'dm') return { code: value.code, role: 'dm' };
  if (value.role === 'player' && 'displayName' in value && typeof value.displayName === 'string') {
    return { code: value.code, role: 'player', displayName: value.displayName };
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

  async restoreRoom(role: RoomRole): Promise<GameRoom | null> {
    const { data: sessionData, error: sessionError } = await this.client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) return null;
    const { data, error } = await this.client.rpc('get_my_game_room', { requested_role: role });
    if (error) throw error;
    if (data === null) return null;
    const room = parseRoom(data);
    if (room.role !== role) throw new Error('Unerwartete Raumrolle vom Server.');
    return room;
  }

  async createRoom(): Promise<GameRoom> {
    await this.ensureSession();
    const { data, error } = await this.client.rpc('create_game_room');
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
