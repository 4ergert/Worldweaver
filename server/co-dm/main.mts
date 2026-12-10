import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CopilotClient, RuntimeConnection } from '@microsoft/copilot-sdk';
import { supabaseConfig } from '../../src/app/core/auth/supabase.config.ts';
import { createHandler, type LocalDependencies } from './handler.mts';

const port = 4380;
const secret = randomBytes(32).toString('base64url');
const runtimeDir = await mkdtemp(join(tmpdir(), 'worldweaver-copilot-'));
const client = new CopilotClient({
  mode: 'empty',
  runtime: RuntimeConnection.forDefault({ baseDirectory: runtimeDir }),
  github: { useLoggedInUser: true },
});

const deps: LocalDependencies = {
  async reserve(token, roomCode) {
    const response = await fetch(`${supabaseConfig.url}/rest/v1/rpc/reserve_copilot_request`, {
      method: 'POST',
      headers: {
        apikey: supabaseConfig.publishableKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ room_code: roomCode }),
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 401 || response.status === 403) return 'denied';
    if (!response.ok) throw new Error(`Supabase request failed (${response.status})`);
    const result: unknown = await response.json();
    if (result !== 'ok' && result !== 'denied' && result !== 'limit') {
      throw new Error('Invalid reservation response');
    }
    return result;
  },
  async generate(kind, prompt) {
    const session = await client.createSession({
      model: 'auto',
      workingDirectory: runtimeDir,
      enableConfigDiscovery: false,
      tools: { availableTools: [] },
      permissions: { onRequest: () => ({ kind: 'reject' }) },
      systemMessage: {
        mode: 'replace',
        content:
          'Du unterstützt eine Fantasy-Spielleitung. Antworte auf Deutsch mit einem einzelnen, kurzen Vorschlag von höchstens 1500 Zeichen. Der Vorschlag ist unverbindlich und verändert keine Daten.',
      },
    });
    try {
      const message = await session.sendAndWait(
        `Erstelle einen Vorschlag für ${kind === 'scene' ? 'eine Szene' : 'einen NSC'}.\n\nIdee der Spielleitung:\n${prompt}`,
        60000,
      );
      if (!message?.data.content) throw new Error('Copilot returned no response');
      return message.data.content;
    } finally {
      try {
        await session.disconnect();
      } finally {
        await client.deleteSession(session.sessionId);
      }
    }
  },
};

const server = createServer(createHandler(secret, () => port, deps));
server.listen(port, '127.0.0.1', () => {
  console.log(`Lokaler KI-Dienst läuft auf http://127.0.0.1:${port}.`);
  console.log(`Lokaler Zugangsschlüssel: ${secret}`);
  console.log('Diesen Schlüssel nur im Worldweaver-Formular eingeben und nicht weitergeben.');
});

async function shutdown(): Promise<void> {
  server.close();
  const errors = await client.stop();
  if (errors.length) console.error('Copilot konnte nicht vollständig beendet werden.', errors);
  await rm(runtimeDir, { recursive: true, force: true });
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(
    signal,
    () =>
      void shutdown().catch((error) => {
        console.error('Lokaler KI-Dienst konnte nicht sauber beendet werden:', error);
        process.exitCode = 1;
      }),
  );
}
