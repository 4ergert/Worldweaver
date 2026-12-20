import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';
import { SceneZone } from '../scene/scene-zones.service';
import { TokenMap } from '../world/map-tokens.service';

export type ProposalKind = 'scene' | 'npc';

export class CoDmAccessError extends Error {}

/** Von der KI vorgeschlagene Zone; wird erst nach Prüfung durch die Spielleitung gespeichert. */
export type ZoneSuggestion = Pick<
  SceneZone,
  | 'name'
  | 'x'
  | 'y'
  | 'w'
  | 'h'
  | 'radius'
  | 'requiresItem'
  | 'requiresFlag'
  | 'setsFlag'
  | 'successText'
  | 'missingText'
  | 'farText'
  | 'doneText'
>;

const FLAG = /^[a-z0-9_]{1,40}$/;

function number(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
    throw new Error('Der KI-Dienst hat eine ungültige Zone geliefert.');
  return value;
}

function text(value: unknown, max: number, required = false): string {
  if (typeof value !== 'string' || [...value].length > max || (required && !value.trim()))
    throw new Error('Der KI-Dienst hat eine ungültige Zone geliefert.');
  return value;
}

export function parseZoneSuggestion(value: unknown): ZoneSuggestion {
  if (typeof value !== 'object' || value === null || !('zone' in value))
    throw new Error('Der KI-Dienst hat eine ungültige Zone geliefert.');
  const zone = value.zone as Record<string, unknown>;
  if (typeof zone !== 'object' || zone === null)
    throw new Error('Der KI-Dienst hat eine ungültige Zone geliefert.');
  const flag = (key: string): string => {
    const result = text(zone[key], 40);
    if (result && !FLAG.test(result))
      throw new Error('Der KI-Dienst hat eine ungültige Zone geliefert.');
    return result;
  };
  const x = number(zone['x'], 0, 99);
  const y = number(zone['y'], 0, 99);
  return {
    name: text(zone['name'], 40, true),
    x,
    y,
    w: number(zone['w'], 1, 100 - x),
    h: number(zone['h'], 1, 100 - y),
    radius: number(zone['radius'], 0, 100),
    requiresItem: text(zone['requiresItem'], 80),
    requiresFlag: flag('requiresFlag'),
    setsFlag: flag('setsFlag'),
    successText: text(zone['successText'], 400, true),
    missingText: text(zone['missingText'], 400),
    farText: text(zone['farText'], 400),
    doneText: text(zone['doneText'], 400),
  };
}

@Injectable({ providedIn: 'root' })
export class CoDmService {
  private readonly client = inject(SupabaseService).client;

  async suggest(
    roomCode: string,
    kind: ProposalKind,
    prompt: string,
    localKey: string,
  ): Promise<string> {
    const data = await this.post('/co-dm', { roomCode, kind, prompt }, localKey, 80000);
    if (
      typeof data !== 'object' ||
      data === null ||
      !('proposal' in data) ||
      typeof data.proposal !== 'string' ||
      !data.proposal.trim() ||
      data.proposal.length > 2000
    ) {
      throw new Error('Der KI-Dienst hat eine ungültige Antwort geliefert.');
    }
    return data.proposal;
  }

  /** Lässt die KI die Karte ansehen und eine neue Zone mit Interaktion vorschlagen. */
  async suggestZone(
    roomCode: string,
    map: TokenMap,
    idea: string,
    zones: readonly Pick<SceneZone, 'name' | 'x' | 'y' | 'w' | 'h'>[],
    localKey: string,
  ): Promise<ZoneSuggestion> {
    const existing = zones.map(({ name, x, y, w, h }) => ({ name, x, y, w, h }));
    return parseZoneSuggestion(
      await this.post('/scene-zone', { roomCode, map, idea, zones: existing }, localKey, 100000),
    );
  }

  private async post(
    path: string,
    body: object,
    localKey: string,
    timeout: number,
  ): Promise<unknown> {
    const { data: session, error: sessionError } = await this.client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session.session || session.session.user.is_anonymous) {
      throw new CoDmAccessError(
        'Bitte melde dich mit einem bestätigten Konto an, um KI-Vorschläge zu nutzen.',
      );
    }
    if (!['http://localhost:4200', 'http://127.0.0.1:4200'].includes(location.origin)) {
      throw new CoDmAccessError('Der Copilot-Prototyp funktioniert nur in der lokalen App.');
    }
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const nonce = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
    let response: Response;
    try {
      response = await fetch(`http://127.0.0.1:4380/challenge?nonce=${nonce}`, {
        signal: AbortSignal.timeout(5000),
      });
    } catch (error) {
      console.error('Lokaler KI-Dienst nicht erreichbar:', error);
      throw new CoDmAccessError('Bitte starte zuerst den lokalen KI-Dienst mit npm run ai:local.');
    }
    if (!response.ok)
      throw new CoDmAccessError('Der lokale KI-Dienst konnte nicht geprüft werden.');
    const challenge: unknown = await response.json();
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(localKey),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(nonce));
    const proof = Array.from(new Uint8Array(signature), (value) =>
      value.toString(16).padStart(2, '0'),
    ).join('');
    if (
      typeof challenge !== 'object' ||
      challenge === null ||
      !('proof' in challenge) ||
      challenge.proof !== proof
    ) {
      throw new CoDmAccessError('Der lokale Zugangsschlüssel ist ungültig.');
    }
    response = await fetch(`http://127.0.0.1:4380${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.session.access_token}`,
        'Content-Type': 'application/json',
        'X-Worldweaver-Key': localKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    if (response.status === 401 || response.status === 403) {
      throw new CoDmAccessError(
        'Nur angemeldete Spielleitungen der Gruppe können Vorschläge anfordern.',
      );
    }
    if (response.status === 429) {
      throw new CoDmAccessError('Das projektweite Tageslimit für KI-Vorschläge ist erreicht.');
    }
    if (response.status === 409) {
      throw new CoDmAccessError('Der lokale KI-Dienst bearbeitet bereits eine Anfrage.');
    }
    if (!response.ok) throw new Error(`Lokaler KI-Dienst: HTTP ${response.status}`);
    return response.json();
  }
}
