import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createHandler, type LocalDependencies } from './handler.mts';

test('lokaler Dienst prüft Herkunft, Zugangsschlüssel und Reservierung', async () => {
  let port = 0;
  let reservation: 'ok' | 'denied' | 'limit' = 'ok';
  let calls = 0;
  const deps: LocalDependencies = {
    reserve: async () => reservation,
    generate: async () => {
      calls++;
      return 'Ein Vorschlag.';
    },
  };
  const secret = 'a-test-secret';
  const server = createServer(createHandler(secret, () => port, deps));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Server address missing');
  port = address.port;
  const url = `http://127.0.0.1:${port}`;
  const nonce = '01'.repeat(16);
  const valid = { roomCode: 'A1B2C3D4E5', kind: 'scene', prompt: 'Ein Turm' };
  const request = (key: string, origin = 'http://localhost:4200') =>
    fetch(`${url}/co-dm`, {
      method: 'POST',
      headers: {
        Origin: origin,
        'X-Worldweaver-Key': key,
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(valid),
    });
  try {
    const challenge = await fetch(`${url}/challenge?nonce=${nonce}`, {
      headers: { Origin: 'http://localhost:4200' },
    });
    assert.deepEqual(await challenge.json(), {
      proof: createHmac('sha256', secret).update(nonce).digest('hex'),
    });
    assert.equal((await request(secret, 'https://other.example')).status, 403);
    assert.equal((await request('wrong')).status, 403);
    reservation = 'denied';
    assert.equal((await request(secret)).status, 403);
    reservation = 'limit';
    assert.equal((await request(secret)).status, 429);
    assert.equal(calls, 0);
    reservation = 'ok';
    const response = await request(secret);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { proposal: 'Ein Vorschlag.' });
    assert.equal(calls, 1);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
