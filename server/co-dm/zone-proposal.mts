export const sceneMaps = [
  'tavern',
  'hut',
  'forest_edge',
  'forest_encounter',
  'forest_fork',
  'owl_bridge',
  'glow_mushrooms',
] as const;

export type SceneMap = (typeof sceneMaps)[number];

export interface ZoneRequest {
  map: SceneMap;
  idea: string;
  zones: { name: string; x: number; y: number; w: number; h: number }[];
}

export interface ZoneProposal {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  requiresItem: string;
  requiresFlag: string;
  setsFlag: string;
  successText: string;
  missingText: string;
  farText: string;
  doneText: string;
}

const FLAG = /^[a-z0-9_]{1,40}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finite(value: unknown, message: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(message);
  return value;
}

function text(value: unknown, max: number, required: boolean, message: string): string {
  if (value === null || value === undefined) value = '';
  if (typeof value !== 'string') throw new Error(message);
  const trimmed = value.trim();
  if ((required && !trimmed) || [...trimmed].length > max) throw new Error(message);
  return trimmed;
}

function flag(value: unknown, message: string): string {
  const result = text(value, 40, false, message);
  if (result && !FLAG.test(result)) throw new Error(message);
  return result;
}

/** Prüft die Anfrage des Zonen-Editors; `null` bei ungültigen Angaben. */
export function parseZoneRequest(body: unknown): ZoneRequest | null {
  if (!isRecord(body)) return null;
  const { map, idea, zones } = body;
  if (typeof map !== 'string' || !(sceneMaps as readonly string[]).includes(map)) return null;
  if (typeof idea !== 'string' || idea.length > 500) return null;
  if (!Array.isArray(zones) || zones.length > 30) return null;
  const list: ZoneRequest['zones'] = [];
  for (const zone of zones) {
    if (!isRecord(zone) || typeof zone['name'] !== 'string' || zone['name'].length > 40) return null;
    const values = ['x', 'y', 'w', 'h'].map((key) => zone[key]);
    if (!values.every((value) => typeof value === 'number' && Number.isFinite(value))) return null;
    const [x, y, w, h] = values as number[];
    list.push({ name: zone['name'], x, y, w, h });
  }
  return { map: map as SceneMap, idea: idea.trim(), zones: list };
}

/** Liest die Modellantwort als Zone; Koordinaten werden in den gültigen Bereich gezwungen. */
export function parseZoneProposal(raw: string): ZoneProposal {
  const message = 'Invalid zone proposal';
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error(message);
  const data: unknown = JSON.parse(raw.slice(start, end + 1));
  if (!isRecord(data)) throw new Error(message);
  const x = clamp(finite(data['x'], message), 0, 98);
  const y = clamp(finite(data['y'], message), 0, 98);
  const w = clamp(finite(data['w'], message), 2, 100 - x);
  const h = clamp(finite(data['h'], message), 2, 100 - y);
  return {
    name: text(data['name'], 40, true, message),
    x: round(x),
    y: round(y),
    w: round(w),
    h: round(h),
    radius: round(clamp(finite(data['radius'] ?? 12, message), 0, 100)),
    requiresItem: text(data['requiresItem'], 80, false, message),
    requiresFlag: flag(data['requiresFlag'], message),
    setsFlag: flag(data['setsFlag'], message),
    successText: text(data['successText'], 400, true, message),
    missingText: text(data['missingText'], 400, false, message),
    farText: text(data['farText'], 400, false, message),
    doneText: text(data['doneText'], 400, false, message),
  };
}
