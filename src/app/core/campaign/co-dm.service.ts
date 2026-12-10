import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';

export type ProposalKind = 'scene' | 'npc';

export class CoDmAccessError extends Error {}

@Injectable({ providedIn: 'root' })
export class CoDmService {
  private readonly client = inject(SupabaseService).client;

  async suggest(
    roomCode: string,
    kind: ProposalKind,
    prompt: string,
    localKey: string,
  ): Promise<string> {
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
    response = await fetch('http://127.0.0.1:4380/co-dm', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.session.access_token}`,
        'Content-Type': 'application/json',
        'X-Worldweaver-Key': localKey,
      },
      body: JSON.stringify({ roomCode, kind, prompt }),
      signal: AbortSignal.timeout(80000),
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
    const data: unknown = await response.json();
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
}
