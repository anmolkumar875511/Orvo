import { z } from 'zod';
import { TOOLS } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { createCache, hashKey } from '../../utils/cache.js';
import { makeSource } from '../../utils/source.js';
import { defineTool } from './registry.js';

const TAVILY_URL = 'https://api.tavily.com/search';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const schema = z.object({
  query: z.string().trim().min(2).max(300),
  maxResults: z.number().int().min(1).max(8).default(5),
  topic: z.enum(['general', 'news']).default('general'),
});

export const createWebSearchTool = ({
  apiKey = env.TAVILY_API_KEY,
  cache = createCache({ ttlMs: CACHE_TTL_MS }),
  fetchImpl,
} = {}) => {
  const search = async ({ query, maxResults, topic }) => {
    const key = hashKey(query.toLowerCase(), maxResults, topic);
    if (cache.has(key)) return { ...cache.get(key), cached: true };

    if (!apiKey) throw new AppError('TAVILY_API_KEY is not set', 500, { code: 'CONFIG_ERROR' });

    let res;
    try {
      res = await (fetchImpl ?? fetch)(TAVILY_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, max_results: maxResults, topic, search_depth: 'basic' }),
        signal: AbortSignal.timeout(env.TOOL_TIMEOUT_MS),
      });
    } catch (err) {
      throw new AppError(`Web search failed: ${err.message}`, 502, { code: 'SEARCH_UNREACHABLE' });
    }
    if (!res.ok)
      throw new AppError(`Web search error ${res.status}`, 502, { code: 'SEARCH_ERROR' });

    const data = await res.json();
    const results = (data.results ?? []).map((r) =>
      makeSource({
        url: r.url,
        title: r.title,
        snippet: r.content ?? '',
        publishedAt: r.published_date,
      }),
    );

    const output = { query, results };
    cache.set(key, output);
    return output;
  };

  return defineTool({
    name: TOOLS.WEB_SEARCH,
    description:
      'Search the web. Returns titles, urls, dates and text snippets. Use topic "news" for recent events. Cite only urls that this tool returned.',
    schema,
    execute: search,
    summarize: (out) => `${out.results.length} results${out.cached ? ' (cached)' : ''}`,
  });
};
