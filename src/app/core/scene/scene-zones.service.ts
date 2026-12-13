import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';
import { TokenMap } from '../world/map-tokens.service';

export type TapResultKind = 'none' | 'far' | 'missing' | 'done' | 'ok' | 'need_player';

export interface TapResult {
  result: TapResultKind;
  /** Private Rückmeldung nur für das tippende Gerät. */
  message: string | null;
}

export interface SceneZone {
  id: string | null;
  name: string;
  map: TokenMap;
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  active: boolean;
  requiresItem: string;
  requiresFlag: string;
  setsFlag: string;
  successText: string;
  missingText: string;
  farText: string;
  doneText: string;
}

export interface WorldFlag {
  flag: string;
  set: boolean;
}

export interface SceneEditorData {
  roomId: string;
  zones: SceneZone[];
  flags: WorldFlag[];
}

const TAP_RESULTS: readonly string[] = ['none', 'far', 'missing', 'done', 'ok', 'need_player'];
const MAPS: readonly string[] = [
  'tavern', 'hut', 'forest_edge', 'forest_encounter', 'forest_fork', 'owl_bridge', 'glow_mushrooms',
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FLAG = /^[a-z0-9_]{1,40}$/;

function record(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(message);
  return value as Record<string, unknown>;
}

function number(value: unknown, min: number, max: number, message: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
    throw new Error(message);
  return value;
}

function optionalText(value: unknown, max: number, message: string): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string' || [...value].length > max) throw new Error(message);
  return value;
}

export function parseTapResult(value: unknown): TapResult {
  const message = 'Ungültige Antwort beim Tippen auf die Karte.';
  const data = record(value, message);
  if (typeof data['result'] !== 'string' || !TAP_RESULTS.includes(data['result']))
    throw new Error(message);
  const text = data['message'];
  if (text !== null && text !== undefined && typeof text !== 'string') throw new Error(message);
  return { result: data['result'] as TapResultKind, message: text ? text : null };
}

export function parseSceneZone(value: unknown): SceneZone {
  const message = 'Ungültige Zone vom Server.';
  const data = record(value, message);
  const map = data['map'];
  if (typeof map !== 'string' || !MAPS.includes(map)) throw new Error(message);
  const id = data['id'];
  if (typeof id !== 'string' || !UUID.test(id)) throw new Error(message);
  const name = data['name'];
  if (typeof name !== 'string' || !name.trim() || [...name].length > 40) throw new Error(message);
  if (typeof data['active'] !== 'boolean') throw new Error(message);
  const successText = optionalText(data['successText'], 400, message);
  if (!successText.trim()) throw new Error(message);
  const flag = (key: string): string => {
    const text = optionalText(data[key], 40, message);
    if (text && !FLAG.test(text)) throw new Error(message);
    return text;
  };
  return {
    id,
    name,
    map: map as TokenMap,
    x: number(data['x'], 0, 100, message),
    y: number(data['y'], 0, 100, message),
    w: number(data['w'], 1, 100, message),
    h: number(data['h'], 1, 100, message),
    radius: number(data['radius'], 0, 100, message),
    active: data['active'],
    requiresItem: optionalText(data['requiresItem'], 80, message),
    requiresFlag: flag('requiresFlag'),
    setsFlag: flag('setsFlag'),
    successText,
    missingText: optionalText(data['missingText'], 400, message),
    farText: optionalText(data['farText'], 400, message),
    doneText: optionalText(data['doneText'], 400, message),
  };
}

export function parseSceneEditor(value: unknown): SceneEditorData {
  const message = 'Ungültige Zonendaten vom Server.';
  const data = record(value, message);
  const roomId = data['roomId'];
  if (typeof roomId !== 'string' || !UUID.test(roomId)) throw new Error(message);
  if (!Array.isArray(data['zones']) || !Array.isArray(data['flags'])) throw new Error(message);
  return {
    roomId,
    zones: data['zones'].map(parseSceneZone),
    flags: data['flags'].map((item): WorldFlag => {
      const flag = record(item, message);
      if (typeof flag['flag'] !== 'string' || !FLAG.test(flag['flag']) || typeof flag['set'] !== 'boolean')
        throw new Error(message);
      return { flag: flag['flag'], set: flag['set'] };
    }),
  };
}

@Injectable({ providedIn: 'root' })
export class SceneZonesService {
  private readonly client = inject(SupabaseService).client;

  async tap(
    code: string,
    map: TokenMap,
    x: number,
    y: number,
    actingPlayer: string | null,
  ): Promise<TapResult> {
    const { data, error } = await this.client.rpc('tap_scene_position', {
      room_code: code,
      target_map: map,
      tap_x: x,
      tap_y: y,
      acting_player: actingPlayer,
    });
    if (error) throw error;
    return parseTapResult(data);
  }

  async load(code: string, map: TokenMap): Promise<SceneEditorData> {
    const { data, error } = await this.client.rpc('get_scene_editor', {
      room_code: code,
      target_map: map,
    });
    if (error) throw error;
    return parseSceneEditor(data);
  }

  async save(code: string, zone: SceneZone): Promise<string> {
    const { data, error } = await this.client.rpc('save_scene_zone', {
      room_code: code,
      zone_id: zone.id,
      zone_data: {
        map: zone.map,
        name: zone.name,
        x: zone.x,
        y: zone.y,
        w: zone.w,
        h: zone.h,
        radius: zone.radius,
        active: zone.active,
        requiresItem: zone.requiresItem,
        requiresFlag: zone.requiresFlag,
        setsFlag: zone.setsFlag,
        successText: zone.successText,
        missingText: zone.missingText,
        farText: zone.farText,
        doneText: zone.doneText,
      },
    });
    if (error) throw error;
    if (typeof data !== 'string' || !UUID.test(data)) throw new Error('Ungültige Zonenkennung vom Server.');
    return data;
  }

  async delete(code: string, zoneId: string): Promise<void> {
    const { error } = await this.client.rpc('delete_scene_zone', {
      room_code: code,
      zone_id: zoneId,
    });
    if (error) throw error;
  }

  async test(code: string, zoneId: string): Promise<void> {
    const { error } = await this.client.rpc('test_scene_zone', {
      room_code: code,
      zone_id: zoneId,
    });
    if (error) throw error;
  }

  async setFlag(code: string, flag: string, value: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_world_flag', {
      room_code: code,
      flag_name: flag,
      flag_value: value,
    });
    if (error) throw error;
  }
}
