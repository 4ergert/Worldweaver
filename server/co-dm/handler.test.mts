import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createHandler, type LocalDependencies } from './handler.mts';
import { parseZoneProposal } from './zone-proposal.mts';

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
    generateZone: async () => {
      calls++;
      return 'Hier: {"name":"Truhe","x":30,"y":40,"w":300,"h":8,"setsFlag":"chest_opened","successText":"Die Truhe springt auf."}';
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
    const zoneBody = { roomCode: 'A1B2C3D4E5', map: 'tavern', idea: '', zones: [] };
    const zoneRequest = (body: object) =>
      fetch(`${url}/scene-zone`, {
        method: 'POST',
        headers: {
          Origin: 'http://localhost:4200',
          'X-Worldweaver-Key': secret,
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    assert.equal((await zoneRequest({ ...zoneBody, map: 'unknown' })).status, 400);
    assert.equal(calls, 1);
    reservation = 'limit';
    assert.equal((await zoneRequest(zoneBody)).status, 429);
    assert.equal(calls, 1);
    reservation = 'ok';
    const zone = await zoneRequest(zoneBody);
    assert.equal(zone.status, 200);
    assert.deepEqual(await zone.json(), {
      zone: {
        name: 'Truhe',
        x: 30,
        y: 40,
        w: 70,
        h: 8,
        radius: 12,
        requiresItem: '',
        requiresFlag: '',
        setsFlag: 'chest_opened',
        successText: 'Die Truhe springt auf.',
        missingText: '',
        farText: '',
        doneText: '',
      },
    });
    assert.equal(calls, 2);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('Zonenvorschlag wird geprüft und begrenzt', () => {
  const valid = '```json\n{"name":"Kamin","x":-5,"y":20,"w":1,"h":10,"radius":500,"successText":"Es knistert."}\n```';
  assert.deepEqual(parseZoneProposal(valid), {
    name: 'Kamin',
    x: 0,
    y: 20,
    w: 2,
    h: 10,
    radius: 100,
    requiresItem: '',
    requiresFlag: '',
    setsFlag: '',
    successText: 'Es knistert.',
    missingText: '',
    farText: '',
    doneText: '',
  });
  assert.throws(() => parseZoneProposal('kein JSON'));
  assert.throws(() => parseZoneProposal('{"name":"A","x":1,"y":1,"w":5,"h":5,"successText":""}'));
  assert.throws(() =>
    parseZoneProposal('{"name":"A","x":1,"y":1,"w":5,"h":5,"successText":"x","setsFlag":"Bad Flag"}'),
  );
});

