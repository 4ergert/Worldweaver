import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';

export interface TableSession {
  roomId: string;
  roomCode: string;
  expiresAt: Date;
}

export interface TableState {
  version: string;
  moves: boolean;
  hint: string | null;
  /** Anzahl verbundener Tablets, nur für die Spielleitung. */
  tables: number | null;
}

export interface TableToken {
  token: string;
  expiresAt: Date;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[0-9a-f]{64}$/;

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw new Error('Ungültige Tischdaten.');
  return value as Record<string, unknown>;
}

function parseDate(value: unknown): Date {
  const date = typeof value === 'string' ? new Date(value) : new Date(NaN);
  if (Number.isNaN(date.getTime())) throw new Error('Ungültiges Ablaufdatum vom Server.');
  return date;
}

function parseSession(value: unknown): TableSession {
  const data = record(value);
  if (
    typeof data['roomId'] !== 'string' ||
    !UUID.test(data['roomId']) ||
    typeof data['roomCode'] !== 'string' ||
    !/^[0-9A-F]{10}$/.test(data['roomCode'])
  )
    throw new Error('Ungültige Tischsitzung vom Server.');
  return {
    roomId: data['roomId'],
    roomCode: data['roomCode'],
    expiresAt: parseDate(data['expiresAt']),
  };
}

/** Der Kopplungs-Token steht im Link-Fragment, damit er nie an den Webserver geschickt wird. */
export function tableLink(token: string, base = document.baseURI): string {
  return `${new URL('tisch', base).href}#${token}`;
}

export function tokenFromHash(hash: string): string | null {
  const token = hash.replace(/^#/, '');
  return TOKEN.test(token) ? token : null;
}

@Injectable({ providedIn: 'root' })
export class TableService {
  private readonly client = inject(SupabaseService).client;

  async createToken(roomCode: string): Promise<TableToken> {
    const { data, error } = await this.client.rpc('create_table_token', { room_code: roomCode });
    if (error) throw error;
    const result = record(data);
    if (typeof result['token'] !== 'string' || !TOKEN.test(result['token']))
      throw new Error('Ungültiger Tisch-Token vom Server.');
    return { token: result['token'], expiresAt: parseDate(result['expiresAt']) };
  }

  /** Meldet das Gerät anonym an, falls nötig, und löst den Token aus dem QR-Code ein. */
  async claim(token: string): Promise<TableSession> {
    await this.ensureSignedIn();
    const { data, error } = await this.client.rpc('claim_table_session', { table_token: token });
    if (error) throw error;
    return parseSession(data);
  }

  async current(): Promise<TableSession | null> {
    const { data: sessionData, error: sessionError } = await this.client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) return null;
    const { data, error } = await this.client.rpc('get_my_table_session');
    if (error) throw error;
    return data === null ? null : parseSession(data);
  }

  async leave(): Promise<void> {
    const { error } = await this.client.rpc('leave_table_session');
    if (error) throw error;
  }

  async revoke(roomCode: string): Promise<void> {
    const { error } = await this.client.rpc('revoke_table_sessions', { room_code: roomCode });
    if (error) throw error;
  }

  async state(roomCode: string): Promise<TableState> {
    const { data, error } = await this.client.rpc('get_table_state', { room_code: roomCode });
    if (error) throw error;
    const state = record(data);
    if (
      typeof state['version'] !== 'string' ||
      !UUID.test(state['version']) ||
      typeof state['moves'] !== 'boolean' ||
      (state['hint'] !== null && typeof state['hint'] !== 'string') ||
      (state['tables'] !== null && typeof state['tables'] !== 'number')
    )
      throw new Error('Ungültiger Tischstatus vom Server.');
    return {
      version: state['version'],
      moves: state['moves'],
      hint: state['hint'] || null,
      tables: state['tables'],
    };
  }

  async setMoves(roomCode: string, allow: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_table_options', {
      room_code: roomCode,
      allow_moves: allow,
    });
    if (error) throw error;
  }

  async setHint(roomCode: string, text: string): Promise<void> {
    const { error } = await this.client.rpc('set_table_hint', {
      room_code: roomCode,
      hint_text: text,
    });
    if (error) throw error;
  }

  async collectMushroom(roomCode: string, mushroom: number, player: string): Promise<void> {
    const { error } = await this.client.rpc('table_collect_glow_mushroom', {
      room_code: roomCode,
      target_mushroom: mushroom,
      target_player: player,
    });
    if (error) throw error;
  }

  private async ensureSignedIn(): Promise<void> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (data.session) return;
    const result = await this.client.auth.signInAnonymously();
    if (result.error) throw result.error;
    if (!result.data.session) throw new Error('Keine Sitzung erhalten.');
  }
}
