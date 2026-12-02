import { z } from 'zod';
import { TOOLS } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { createCache, hashKey } from '../../utils/cache.js';
import { makeSource } from '../../utils/source.js';
import { defineTool } from './registry.js';

const API_URL = 'https://en.wikipedia.org/w/api.php';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_EXTRACT = 1000;

const schema = z.object({
  query: z.string().trim().min(2).max(200),
  maxResults: z.number().int().min(1).max(5).default(3),
});

export const createWikipediaTool = ({
  cache = createCache({ ttlMs: CACHE_TTL_MS }),
  fetchImpl,
} = {}) => {
  const lookup = async ({ query, maxResults }) => {
    const key = hashKey(query.toLowerCase(), maxResults);
    if (cache.has(key)) return { ...cache.get(key), cached: true };

    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      generator: 'search',
      gsrsearch: query,
      gsrlimit: String(maxResults),
      prop: 'extracts|info',
      exintro: '1',
      explaintext: '1',
      exlimit: 'max',
      inprop: 'url',
    });

    let res;
    try {
      res = await (fetchImpl ?? fetch)(`${API_URL}?${params}`, {
        headers: { 'User-Agent': 'Orvo/0.1 (multi-agent research project)' },
        signal: AbortSignal.timeout(env.TOOL_TIMEOUT_MS),
      });
    } catch (err) {
      throw new AppError(`Wikipedia failed: ${err.message}`, 502, { code: 'WIKI_UNREACHABLE' });
    }
    if (!res.ok) throw new AppError(`Wikipedia error ${res.status}`, 502, { code: 'WIKI_ERROR' });

    const data = await res.json();
    const results = (data.query?.pages ?? [])
      .sort((a, b) => a.index - b.index)
      .map((page) =>
        makeSource({
          url: page.fullurl,
          title: page.title,
          snippet: page.extract ?? '',
          maxSnippet: MAX_EXTRACT,
          publishedAt: page.touched,
        }),
      );

    const output = { query, results };
    cache.set(key, output);
    return output;
  };

  return defineTool({
    name: TOOLS.WIKIPEDIA,
    description:
      'Look up background facts on Wikipedia. Returns the intro of the best matching articles. Good for definitions, history and basic figures; not for recent news.',
    schema,
    execute: lookup,
    summarize: (out) => `${out.results.length} articles${out.cached ? ' (cached)' : ''}`,
  });
};
