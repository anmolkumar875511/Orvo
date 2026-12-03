import { vi } from 'vitest';
import { TOOLS } from '../../src/config/constants.js';
import { createRunContext } from '../../src/services/orchestrator/runContext.js';
import { createToolRegistry, defineTool } from '../../src/services/tools/registry.js';
import { z } from 'zod';

// Replies are validated with the real schema, so a wrong script shape fails the test.
export const scriptedLlm = (replies) => {
  const queue = [...replies];
  const calls = [];
  const chatJson = vi.fn(async ({ messages, schema }) => {
    calls.push(messages.map((m) => ({ ...m })));
    if (!queue.length) throw new Error('No scripted reply left');
    const next = queue.shift();
    return schema.parse(typeof next === 'function' ? next(messages) : next);
  });
  return { chatJson, calls };
};

export const final = (output) => ({ action: 'final', output });
export const useTools = (...calls) => ({ action: 'tools', calls });

export const source = (n, overrides = {}) => ({
  url: `https://site${n}.com/page`,
  title: `Title ${n}`,
  domain: `site${n}.com`,
  publishedAt: '2025-03-01T00:00:00.000Z',
  snippet: `Snippet ${n}`,
  ...overrides,
});

export const fakeTools = ({ search = [], wiki = [], docs = [] } = {}) =>
  createToolRegistry([
    defineTool({
      name: TOOLS.WEB_SEARCH,
      description: 'search',
      schema: z.object({ query: z.string() }),
      execute: async () => ({ results: search }),
    }),
    defineTool({
      name: TOOLS.WIKIPEDIA,
      description: 'wiki',
      schema: z.object({ query: z.string() }),
      execute: async () => ({ results: wiki }),
    }),
    defineTool({
      name: TOOLS.DOC_RETRIEVAL,
      description: 'docs',
      schema: z.object({ query: z.string() }),
      execute: async () => ({ results: docs }),
    }),
    defineTool({
      name: TOOLS.CALCULATOR,
      description: 'calc',
      schema: z.object({ expression: z.string() }),
      execute: async ({ expression }) => ({ expression, result: '42' }),
    }),
  ]);

export const makeContext = (overrides = {}) => {
  const published = [];
  const context = createRunContext({
    query: 'Does sleep affect memory?',
    publish: (type, data) => published.push({ type, ...data }),
    ...overrides,
  });
  return { context, published };
};
