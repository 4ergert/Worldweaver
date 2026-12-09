export type ProposalKind = 'scene' | 'npc';

export interface CoDmDependencies {
  authenticate(token: string): Promise<string | null>;
  reserve(userId: string, roomCode: string): Promise<'ok' | 'denied' | 'limit'>;
  generate(kind: ProposalKind, prompt: string): Promise<string>;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function response(status: number, body: object): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function readBody(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Empty request');
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 8192) {
      await reader.cancel();
      throw new Error('Request too large');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

export async function handleCoDm(request: Request, deps: CoDmDependencies): Promise<Response> {
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== 'POST') return response(405, { error: 'method' });
  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get('Authorization') ?? '');
  if (!match) return response(401, { error: 'authentication' });

  let body: unknown;
  try {
    body = JSON.parse(await readBody(request));
  } catch {
    return response(400, { error: 'invalid_request' });
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('roomCode' in body) ||
    typeof body.roomCode !== 'string' ||
    !/^[0-9A-F]{10}$/.test(body.roomCode) ||
    !('kind' in body) ||
    (body.kind !== 'scene' && body.kind !== 'npc') ||
    !('prompt' in body) ||
    typeof body.prompt !== 'string' ||
    !body.prompt.trim() ||
    body.prompt.length > 1000
  ) {
    return response(400, { error: 'invalid_request' });
  }

  try {
    const userId = await deps.authenticate(match[1]);
    if (!userId) return response(401, { error: 'authentication' });
    const reservation = await deps.reserve(userId, body.roomCode);
    if (reservation === 'denied') return response(403, { error: 'access_denied' });
    if (reservation === 'limit') return response(429, { error: 'daily_limit' });
    const proposal = (await deps.generate(body.kind, body.prompt.trim())).trim();
    if (!proposal || proposal.length > 2000) throw new Error('Invalid model response');
    return response(200, { proposal });
  } catch (error) {
    console.error('KI-Vorschlag konnte serverseitig nicht erstellt werden:', error);
    return response(502, { error: 'generation_failed' });
  }
}
