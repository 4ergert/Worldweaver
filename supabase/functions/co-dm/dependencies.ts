import type { CoDmDependencies, ProposalKind } from './handler.ts';

export interface CoDmConfig {
  supabaseUrl: string;
  anonKey: string;
  serviceKey: string;
  openAiKey: string;
}

export function createCoDmDependencies(getConfig: () => CoDmConfig): CoDmDependencies {
  return {
    async authenticate(token) {
      const { supabaseUrl, anonKey } = getConfig();
      const result = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000),
      });
      if (result.status === 401 || result.status === 403) return null;
      if (!result.ok) throw new Error(`Authentication service returned ${result.status}`);
      const user: unknown = await result.json();
      if (
        typeof user !== 'object' ||
        user === null ||
        !('id' in user) ||
        typeof user.id !== 'string'
      )
        throw new Error('Invalid authentication response');
      return user.id;
    },
    async reserve(userId, roomCode) {
      const { supabaseUrl, serviceKey } = getConfig();
      const result = await fetch(`${supabaseUrl}/rest/v1/rpc/reserve_ai_request`, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requesting_user: userId, room_code: roomCode }),
        signal: AbortSignal.timeout(10000),
      });
      if (!result.ok) throw new Error(`Reservation service returned ${result.status}`);
      const value: unknown = await result.json();
      if (value !== 'ok' && value !== 'denied' && value !== 'limit') {
        throw new Error('Invalid reservation response');
      }
      return value;
    },
    async generate(kind: ProposalKind, prompt: string) {
      const { openAiKey } = getConfig();
      const result = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { Authorization: `Bearer ${openAiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gpt-4.1-mini',
          store: false,
          max_output_tokens: 500,
          instructions:
            'Du unterstützt eine Fantasy-Spielleitung. Antworte auf Deutsch mit einem einzelnen, kurzen Vorschlag von höchstens 1500 Zeichen. Der Vorschlag ist unverbindlich und verändert keine Daten.',
          input: `Erstelle einen Vorschlag für ${kind === 'scene' ? 'eine Szene' : 'einen NSC'}.\n\nIdee der Spielleitung:\n${prompt}`,
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!result.ok) throw new Error(`OpenAI returned ${result.status}`);
      const data: unknown = await result.json();
      if (
        typeof data !== 'object' ||
        data === null ||
        !('status' in data) ||
        data.status !== 'completed' ||
        !('output' in data) ||
        !Array.isArray(data.output)
      )
        throw new Error('Incomplete model response');
      const texts: string[] = [];
      for (const item of data.output) {
        if (item?.type !== 'message' || !Array.isArray(item.content)) continue;
        for (const part of item.content) {
          if (part?.type === 'refusal') throw new Error('Model refused the request');
          if (part?.type === 'output_text' && typeof part.text === 'string') texts.push(part.text);
        }
      }
      return texts.join('\n');
    },
  };
}
