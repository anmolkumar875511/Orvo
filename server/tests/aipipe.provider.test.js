import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

let provider;

beforeAll(async () => {
  process.env.AIPIPE_TOKEN = 'secret-token';
  process.env.AIPIPE_BASE_URL = 'https://llm.test/v1';
  process.env.AIPIPE_EMBED_URL = 'https://embed.test/v1';
  provider = await import('../src/services/llm/aipipe.provider.js');
});

afterEach(() => vi.unstubAllGlobals());

const mockFetch = (body, ok = true, status = 200) => {
  const fn = vi.fn().mockResolvedValue({ ok, status, json: async () => body });
  vi.stubGlobal('fetch', fn);
  return fn;
};

describe('aipipe provider', () => {
  it('sends chat requests with the bearer token and JSON mode', async () => {
    const fetchMock = mockFetch({
      choices: [{ message: { content: 'hello' } }],
      usage: { total_tokens: 42 },
    });
    const result = await provider.chat({
      model: 'm',
      messages: [{ role: 'user', content: 'hi' }],
      json: true,
      maxTokens: 100,
    });

    expect(result).toEqual({ content: 'hello', usage: { totalTokens: 42 } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://llm.test/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer secret-token');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      model: 'm',
      max_tokens: 100,
      response_format: { type: 'json_object' },
    });
  });

  it('maps upstream failures to 502', async () => {
    mockFetch({}, false, 429);
    await expect(provider.chat({ model: 'm', messages: [] })).rejects.toMatchObject({
      statusCode: 502,
      code: 'LLM_ERROR',
    });
  });

  it('maps network failures to 502', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(provider.chat({ model: 'm', messages: [] })).rejects.toMatchObject({
      code: 'LLM_UNREACHABLE',
    });
  });

  it('rejects an empty completion', async () => {
    mockFetch({ choices: [] });
    await expect(provider.chat({ model: 'm', messages: [] })).rejects.toMatchObject({
      code: 'LLM_EMPTY',
    });
  });

  it('returns embeddings in order', async () => {
    const fetchMock = mockFetch({ data: [{ embedding: [1] }, { embedding: [2] }] });
    await expect(provider.embed(['a', 'b'], 'e')).resolves.toEqual([[1], [2]]);
    expect(fetchMock.mock.calls[0][0]).toBe('https://embed.test/v1/embeddings');
  });
});
