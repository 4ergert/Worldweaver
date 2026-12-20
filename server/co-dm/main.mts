import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CopilotClient, RuntimeConnection } from '@microsoft/copilot-sdk';
import { supabaseConfig } from '../../src/app/core/auth/supabase.config.ts';
import { createHandler, type LocalDependencies } from './handler.mts';
import type { SceneMap } from './zone-proposal.mts';

const port = 4380;
const secret = randomBytes(32).toString('base64url');
const runtimeDir = await mkdtemp(join(tmpdir(), 'worldweaver-copilot-'));
const client = new CopilotClient({
  mode: 'empty',
  runtime: RuntimeConnection.forDefault({ baseDirectory: runtimeDir }),
  github: { useLoggedInUser: true },
});

const mapFiles: Record<SceneMap, string> = {
  tavern: 'taverne-2-5d.png',
  hut: 'baba-jaga-huette-2-5d.png',
  forest_edge: 'waldrand-2-5d.png',
  forest_encounter: 'duesterwald-2-5d.png',
  forest_fork: 'weggabelung-2-5d.png',
  owl_bridge: 'steinbruecke-2-5d.png',
  glow_mushrooms: 'gluehpilze-2-5d.png',
};
const mapDirectory = fileURLToPath(new URL('../../public/maps/', import.meta.url));

type Attachment = { type: 'blob'; data: string; mimeType: string; displayName: string };

async function ask(
  system: string,
  prompt: string,
  attachments: Attachment[] = [],
): Promise<string> {
  const session = await client.createSession({
    model: 'auto',
    workingDirectory: runtimeDir,
    enableConfigDiscovery: false,
    tools: { availableTools: [] },
    permissions: { onRequest: () => ({ kind: 'reject' }) },
    systemMessage: { mode: 'replace', content: system },
  });
  try {
    const message = await session.sendAndWait(
      attachments.length ? { prompt, attachments } : { prompt },
      90000,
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
}

const zoneSystem =
  'Du unterstützt eine Fantasy-Spielleitung beim Anlegen unsichtbarer Interaktionszonen auf Szenenkarten. ' +
  'Du bekommst ein Kartenbild. Finde einen Bildbereich, mit dem Spielfiguren sinnvoll interagieren können ' +
  '(zum Beispiel Kamin, Truhe, Tür, Altar, Regal, Brunnen, Pilze), und erfinde eine kurze Interaktion. ' +
  'Antworte ausschließlich mit einem JSON-Objekt ohne Erklärung und ohne Codeblock. ' +
  'Koordinaten x, y, w, h sind Prozent der Bildbreite und Bildhöhe, Ursprung oben links; die Zone ist 4 bis 25 groß ' +
  'und liegt genau auf dem Objekt. Sie überlappt keine bestehende Zone. Felder: ' +
  'name (höchstens 40 Zeichen, nur für die Spielleitung), x, y, w, h, radius (wie nah eine Figur stehen muss, ' +
  'in Prozent der Bildbreite, meist 10 bis 18), requiresItem (leer, außer die Idee nennt einen Gegenstand), ' +
  'requiresFlag (leer oder Zustand aus a-z, 0-9, _), setsFlag (Zustand aus a-z, 0-9, _, höchstens 40 Zeichen, ' +
  'beschreibt das Ergebnis, zum Beispiel chest_opened), successText (Nachricht für alle bei Erfolg, 1 bis 3 Sätze ' +
  'auf Deutsch, höchstens 400 Zeichen), missingText (nur wenn requiresItem gesetzt ist, sonst leer), ' +
  'farText (kurzer Hinweis, dass die Figur näher heran muss), doneText (kurze Meldung, wenn schon erledigt). ' +
  'Alle Texte sind Deutsch, stimmungsvoll und verraten die Lösung nicht.';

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
    return ask(
      'Du unterstützt eine Fantasy-Spielleitung. Antworte auf Deutsch mit einem einzelnen, kurzen Vorschlag von höchstens 1500 Zeichen. Der Vorschlag ist unverbindlich und verändert keine Daten.',
      `Erstelle einen Vorschlag für ${kind === 'scene' ? 'eine Szene' : 'einen NSC'}.\n\nIdee der Spielleitung:\n${prompt}`,
    );
  },
  async generateZone(request) {
    const image = await readFile(join(mapDirectory, mapFiles[request.map]));
    const existing = request.zones.length
      ? request.zones
          .map((zone) => `- ${zone.name}: x ${zone.x}, y ${zone.y}, Breite ${zone.w}, Höhe ${zone.h}`)
          .join('\n')
      : 'keine';
    const wish = request.idea ? `\n\nWunsch der Spielleitung:\n${request.idea}` : '';
    return ask(
      zoneSystem,
      `Analysiere die angehängte Karte und erzeuge eine neue Zone mit einer Interaktion.\n\nBestehende Zonen (nicht überlappen):\n${existing}${wish}`,
      [{ type: 'blob', data: image.toString('base64'), mimeType: 'image/png', displayName: 'karte.png' }],
    );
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
