import { describe, expect, it, vi } from 'vitest';
import { createCache } from '../src/utils/cache.js';
import { createWebSearchTool } from '../src/services/tools/webSearch.js';

const reply = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

const tavilyBody = {
  results: [
    {
      title: 'Study A',
      url: 'https://www.nih.gov/a',
      content: 'Finding  one',
      published_date: '2025-02-01',
    },
    { title: 'Blog', url: 'https://blog.example.com/b', content: 'Finding two' },
  ],
};

const setup = (fetchImpl) => {
  const tool = createWebSearchTool({ apiKey: 'key', cache: createCache(), fetchImpl });
  const run = (input) => tool.execute(tool.schema.parse(input));
  return { tool, run };
};

describe('webSearch tool', () => {
  it('calls Tavily with the bearer key and maps results to sources', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(tavilyBody));
    const { run } = setup(fetchImpl);

    const out = await run({ query: 'sleep and memory', topic: 'news', maxResults: 2 });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.tavily.com/search');
    expect(init.headers.Authorization).toBe('Bearer key');
    expect(JSON.parse(init.body)).toMatchObject({
      query: 'sleep and memory',
      max_results: 2,
      topic: 'news',
    });
    expect(out.results[0]).toEqual({
      url: 'https://www.nih.gov/a',
      title: 'Study A',
      domain: 'nih.gov',
      publishedAt: '2025-02-01T00:00:00.000Z',
      snippet: 'Finding one',
    });
    expect(out.results[1].publishedAt).toBeNull();
  });

  it('serves repeated queries from the cache, ignoring case and spaces', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(tavilyBody));
    const { run, tool } = setup(fetchImpl);

    await run({ query: 'Sleep And Memory' });
    const second = await run({ query: '  sleep and memory ' });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(second.cached).toBe(true);
    expect(tool.summarize(second)).toContain('(cached)');
  });

  it('uses defaults for optional input', () => {
    const { tool } = setup(vi.fn());
    expect(tool.schema.parse({ query: 'hello' })).toEqual({
      query: 'hello',
      maxResults: 5,
      topic: 'general',
    });
  });

  it('fails clearly without an API key', async () => {
    const tool = createWebSearchTool({ apiKey: '', cache: createCache(), fetchImpl: vi.fn() });
    await expect(
      tool.execute({ query: 'x1', maxResults: 3, topic: 'general' }),
    ).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
    });
  });

  it('maps upstream and network errors to 502', async () => {
    const bad = setup(vi.fn().mockResolvedValue(reply({}, false, 429)));
    await expect(bad.run({ query: 'abc' })).rejects.toMatchObject({ code: 'SEARCH_ERROR' });

    const offline = setup(vi.fn().mockRejectedValue(new Error('offline')));
    await expect(offline.run({ query: 'abc' })).rejects.toMatchObject({
      code: 'SEARCH_UNREACHABLE',
    });
  });

  it('does not cache failures', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({}, false, 500))
      .mockResolvedValueOnce(reply(tavilyBody));
    const { run } = setup(fetchImpl);
    await expect(run({ query: 'retry me' })).rejects.toThrow();
    await expect(run({ query: 'retry me' })).resolves.toMatchObject({ results: expect.any(Array) });
  });
});
