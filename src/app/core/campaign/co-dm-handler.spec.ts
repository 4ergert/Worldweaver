import { CoDmDependencies, handleCoDm } from '../../../../supabase/functions/co-dm/handler';

describe('KI-Edge-Function', () => {
  const deps: CoDmDependencies = {
    authenticate: vi.fn(),
    reserve: vi.fn(),
    generate: vi.fn(),
  };
  const request = (body: object, token = 'token') =>
    new Request('https://example.test/co-dm', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const valid = { roomCode: 'A1B2C3D4E5', kind: 'scene', prompt: 'Ein alter Turm' };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(deps.authenticate).mockResolvedValue('user-id');
    vi.mocked(deps.reserve).mockResolvedValue('ok');
    vi.mocked(deps.generate).mockResolvedValue('Ein Vorschlag.');
  });

  it('generiert erst nach Authentifizierung und Reservierung', async () => {
    const result = await handleCoDm(request(valid), deps);
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ proposal: 'Ein Vorschlag.' });
    expect(deps.reserve).toHaveBeenCalledWith('user-id', 'A1B2C3D4E5');
    expect(deps.generate).toHaveBeenCalledWith('scene', 'Ein alter Turm');
  });

  it.each([
    ['denied', 403],
    ['limit', 429],
  ] as const)('ruft das Modell bei %s nicht auf', async (reservation, status) => {
    vi.mocked(deps.reserve).mockResolvedValue(reservation);
    const result = await handleCoDm(request(valid), deps);
    expect(result.status).toBe(status);
    expect(deps.generate).not.toHaveBeenCalled();
  });

  it('lehnt ungültige Sitzung und Eingaben ohne Modellaufruf ab', async () => {
    vi.mocked(deps.authenticate).mockResolvedValue(null);
    expect((await handleCoDm(request(valid), deps)).status).toBe(401);
    expect((await handleCoDm(request({ ...valid, prompt: 'x'.repeat(1001) }), deps)).status).toBe(
      400,
    );
    expect(deps.reserve).not.toHaveBeenCalled();
    expect(deps.generate).not.toHaveBeenCalled();
  });
});
