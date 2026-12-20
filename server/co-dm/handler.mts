import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { parseZoneProposal, parseZoneRequest, type ZoneRequest } from './zone-proposal.mts';

type Kind = 'scene' | 'npc';

export interface LocalDependencies {
  reserve(token: string, roomCode: string): Promise<'ok' | 'denied' | 'limit'>;
  generate(kind: Kind, prompt: string): Promise<string>;
  /** Liefert die rohe Modellantwort; der Handler prüft sie. */
  generateZone(request: ZoneRequest): Promise<string>;
}

export function createHandler(
  secret: string,
  getPort: () => number,
  deps: LocalDependencies,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  let busy = false;
  const allowedOrigins = new Set(['http://localhost:4200', 'http://127.0.0.1:4200']);

  function reply(res: ServerResponse, status: number, body: object): void {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }

  return async (req, res) => {
    const origin = req.headers.origin;
    if (req.headers.host !== `127.0.0.1:${getPort()}` || !origin || !allowedOrigins.has(origin)) {
      reply(res, 403, { error: 'origin' });
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, x-worldweaver-key');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method === 'GET') {
      const url = new URL(req.url ?? '', `http://127.0.0.1:${getPort()}`);
      const nonce = url.searchParams.get('nonce');
      if (url.pathname !== '/challenge' || !nonce || !/^[0-9a-f]{32}$/.test(nonce)) {
        reply(res, 400, { error: 'invalid_request' });
        return;
      }
      const proof = createHmac('sha256', secret).update(nonce).digest('hex');
      reply(res, 200, { proof });
      return;
    }
    if (req.method !== 'POST' || (req.url !== '/co-dm' && req.url !== '/scene-zone')) {
      reply(res, 404, { error: 'not_found' });
      return;
    }
    const zoneRoute = req.url === '/scene-zone';
    const key = req.headers['x-worldweaver-key'];
    const received = Buffer.from(typeof key === 'string' ? key : '');
    const expected = Buffer.from(secret);
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      reply(res, 403, { error: 'local_key' });
      return;
    }
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
    if (!match) {
      reply(res, 401, { error: 'authentication' });
      return;
    }
    if (busy) {
      reply(res, 409, { error: 'busy' });
      return;
    }
    busy = true;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 8192) {
          reply(res, 413, { error: 'invalid_request' });
          return;
        }
        chunks.push(bytes);
      }
      let body: unknown;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        reply(res, 400, { error: 'invalid_request' });
        return;
      }
      if (
        typeof body !== 'object' ||
        body === null ||
        !('roomCode' in body) ||
        typeof body.roomCode !== 'string' ||
        !/^[0-9A-F]{10}$/.test(body.roomCode)
      ) {
        reply(res, 400, { error: 'invalid_request' });
        return;
      }
      let action: (() => Promise<object>) | null = null;
      if (zoneRoute) {
        const request = parseZoneRequest(body);
        if (request) {
          action = async () => ({ zone: parseZoneProposal(await deps.generateZone(request)) });
        }
      } else if (
        'kind' in body &&
        (body.kind === 'scene' || body.kind === 'npc') &&
        'prompt' in body &&
        typeof body.prompt === 'string' &&
        body.prompt.trim() &&
        body.prompt.length <= 1000
      ) {
        const { kind } = body;
        const prompt = body.prompt.trim();
        action = async () => {
          const proposal = (await deps.generate(kind, prompt)).trim();
          if (!proposal || proposal.length > 2000) throw new Error('Invalid model response');
          return { proposal };
        };
      }
      if (!action) {
        reply(res, 400, { error: 'invalid_request' });
        return;
      }
      const reservation = await deps.reserve(match[1], body.roomCode);
      if (reservation === 'denied') {
        reply(res, 403, { error: 'access_denied' });
        return;
      }
      if (reservation === 'limit') {
        reply(res, 429, { error: 'daily_limit' });
        return;
      }
      reply(res, 200, await action());
    } catch (error) {
      const detail =
        error instanceof Error && /^Supabase request failed \(\d{3}\)$/.test(error.message)
          ? error.message
          : 'Copilot-Anfrage fehlgeschlagen; Anmeldung und Abo prüfen.';
      console.error('Lokaler KI-Dienst fehlgeschlagen:', detail);
      reply(res, 502, { error: 'generation_failed' });
    } finally {
      busy = false;
    }
  };
}
