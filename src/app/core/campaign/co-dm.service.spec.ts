import { TestBed } from '@angular/core/testing';
import { CoDmService, parseZoneSuggestion } from './co-dm.service';
import { SupabaseService } from '../auth/supabase.service';

describe('CoDmService', () => {
  const getSession = vi.fn();
  const fetchMock = vi.fn();
  const proof = '01'.repeat(32);

  beforeEach(() => {
    vi.resetAllMocks();
    getSession.mockResolvedValue({
      data: { session: { access_token: 'test-token', user: { is_anonymous: false } } },
      error: null,
    });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ proof })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ proposal: 'Eine Szene.' })));
    vi.stubGlobal('location', { origin: 'http://localhost:4200' });
    vi.stubGlobal('crypto', {
      getRandomValues: (array: Uint8Array) => array,
      subtle: {
        importKey: vi.fn().mockResolvedValue({}),
        sign: vi.fn().mockResolvedValue(new Uint8Array(32).fill(1).buffer),
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: { client: { auth: { getSession } } },
        },
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('übermittelt die Idee nur an den nachgewiesenen lokalen Dienst', async () => {
    const service = TestBed.inject(CoDmService);
    await expect(service.suggest('A1B2C3D4E5', 'npc', 'Ein Händler', 'local-key')).resolves.toBe(
      'Eine Szene.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('http://127.0.0.1:4380/co-dm');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      roomCode: 'A1B2C3D4E5',
      kind: 'npc',
      prompt: 'Ein Händler',
    });
  });

  it('übermittelt für die KI-Zone Karte, Wunsch und bestehende Zonen an den lokalen Dienst', async () => {
    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ proof })))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            zone: {
              name: 'Truhe',
              x: 30,
              y: 40,
              w: 10,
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
          }),
        ),
      );
    const zone = { name: 'Kamin', x: 64, y: 21, w: 9, h: 12 };
    const saved = { ...zone, radius: 12 };
    const result = await TestBed.inject(CoDmService).suggestZone(
      'A1B2C3D4E5',
      'tavern',
      'Ein Rätsel',
      [saved],
      'local-key',
    );
    expect(result.setsFlag).toBe('chest_opened');
    expect(fetchMock.mock.calls[1][0]).toBe('http://127.0.0.1:4380/scene-zone');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      roomCode: 'A1B2C3D4E5',
      map: 'tavern',
      idea: 'Ein Rätsel',
      zones: [zone],
    });
  });

  it('lehnt eine ungültige KI-Zone ab', () => {
    expect(() => parseZoneSuggestion({ zone: { name: 'A', x: 120 } })).toThrow('ungültige Zone');
    expect(() => parseZoneSuggestion({})).toThrow('ungültige Zone');
  });

  it('sendet keine Sitzung an einen Dienst mit falschem Zugangsschlüssel', async () => {
    fetchMock.mockReset().mockResolvedValueOnce(new Response(JSON.stringify({ proof: 'wrong' })));
    await expect(
      TestBed.inject(CoDmService).suggest('A1B2C3D4E5', 'scene', 'Idee', 'wrong'),
    ).rejects.toThrow('Zugangsschlüssel');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('verweigert Gästen den Aufruf und zeigt das serverseitige Tageslimit', async () => {
    const service = TestBed.inject(CoDmService);
    getSession.mockResolvedValueOnce({
      data: { session: { user: { is_anonymous: true } } },
      error: null,
    });
    await expect(service.suggest('A1B2C3D4E5', 'scene', 'Idee', 'local-key')).rejects.toThrow(
      'melde dich',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock
      .mockReset()
      .mockResolvedValueOnce(new Response(JSON.stringify({ proof })))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    await expect(service.suggest('A1B2C3D4E5', 'scene', 'Idee', 'local-key')).rejects.toThrow(
      'Tageslimit',
    );
  });
});
