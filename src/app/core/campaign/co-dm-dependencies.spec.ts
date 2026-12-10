import { createCoDmDependencies } from '../../../../supabase/functions/co-dm/dependencies';

describe('KI-Anbindung', () => {
  const config = {
    supabaseUrl: 'https://example.test',
    anonKey: 'test-public-key',
    serviceKey: 'test-service-key',
    openAiKey: 'test-model-key',
  };
  const deps = createCoDmDependencies(() => config);

  afterEach(() => vi.unstubAllGlobals());

  it('fragt die Responses API ohne Speicherung an und extrahiert den Vorschlag', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'completed',
          output: [{ type: 'message', content: [{ type: 'output_text', text: 'Ein NSC.' }] }],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(deps.generate('npc', 'Ein Händler')).resolves.toBe('Ein NSC.');
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(JSON.parse(options.body)).toMatchObject({
      model: 'gpt-4.1-mini',
      store: false,
      max_output_tokens: 500,
      input: expect.stringContaining('Ein Händler'),
    });
  });

  it('lehnt unvollständige und verweigerte Modellantworten ab', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'incomplete', output: [] })))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'completed',
            output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'Nein' }] }],
          }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(deps.generate('scene', 'Idee')).rejects.toThrow('Incomplete');
    await expect(deps.generate('scene', 'Idee')).rejects.toThrow('refused');
  });
});
