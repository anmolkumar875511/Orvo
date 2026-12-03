import { describe, expect, it, vi } from 'vitest';
import { createCache } from '../src/utils/cache.js';
import { createWikipediaTool } from '../src/services/tools/wikipedia.js';

const reply = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

const body = {
  query: {
    pages: [
      {
        index: 2,
        title: 'Second',
        fullurl: 'https://en.wikipedia.org/wiki/Second',
        extract: 'b'.repeat(2000),
        touched: '2025-01-01T00:00:00Z',
      },
      {
        index: 1,
        title: 'First',
        fullurl: 'https://en.wikipedia.org/wiki/First',
        extract: 'First article intro.',
      },
    ],
  },
};

const setup = (fetchImpl) => {
  const tool = createWikipediaTool({ cache: createCache(), fetchImpl });
  return { tool, run: (input) => tool.execute(tool.schema.parse(input)) };
};

describe('wikipedia tool', () => {
  it('searches with the right params and sends a User-Agent', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(body));
    await setup(fetchImpl).run({ query: 'Alan Turing', maxResults: 2 });

    const [url, init] = fetchImpl.mock.calls[0];
    const params = new URL(url).searchParams;
    expect(params.get('gsrsearch')).toBe('Alan Turing');
    expect(params.get('gsrlimit')).toBe('2');
    expect(params.get('prop')).toBe('extracts|info');
    expect(init.headers['User-Agent']).toMatch(/Orvo/);
  });

  it('orders by search rank and trims long extracts', async () => {
    const { run } = setup(vi.fn().mockResolvedValue(reply(body)));
    const out = await run({ query: 'topic' });

    expect(out.results.map((r) => r.title)).toEqual(['First', 'Second']);
    expect(out.results[0]).toMatchObject({
      domain: 'en.wikipedia.org',
      snippet: 'First article intro.',
      publishedAt: null,
    });
    expect(out.results[1].snippet.length).toBe(1000);
    expect(out.results[1].publishedAt).toBe('2025-01-01T00:00:00.000Z');
  });

  it('returns an empty list when nothing matches', async () => {
    const { run, tool } = setup(vi.fn().mockResolvedValue(reply({ batchcomplete: true })));
    const out = await run({ query: 'zzzzqqq' });
    expect(out.results).toEqual([]);
    expect(tool.summarize(out)).toBe('0 articles');
  });

  it('caches repeated lookups', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(body));
    const { run } = setup(fetchImpl);
    await run({ query: 'Topic' });
    await run({ query: 'topic' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('maps failures to 502', async () => {
    await expect(
      setup(vi.fn().mockResolvedValue(reply({}, false, 503))).run({ query: 'abc' }),
    ).rejects.toMatchObject({ code: 'WIKI_ERROR' });
    await expect(
      setup(vi.fn().mockRejectedValue(new Error('x'))).run({ query: 'abc' }),
    ).rejects.toMatchObject({ code: 'WIKI_UNREACHABLE' });
  });
});
