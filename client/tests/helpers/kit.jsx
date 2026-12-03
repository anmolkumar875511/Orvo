import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { Toaster } from '../../src/components/ui';

export class FakeEventSource {
  static instances = [];
  static CLOSED = 2;

  constructor(url) {
    this.url = url;
    this.listeners = {};
    this.readyState = 1;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  emit(event) {
    (this.listeners[event.type] ?? []).forEach((fn) => fn({ data: JSON.stringify(event) }));
  }

  static get last() {
    return FakeEventSource.instances.at(-1);
  }

  static reset() {
    FakeEventSource.instances = [];
  }
}

export const ev = (id, type, payload = {}, agent = null) => ({
  id,
  runId: 'r1',
  type,
  agent,
  payload,
  ts: 1000 + id * 1000,
});

export const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

// routes: { 'GET /research/abc': body | (init) => response }
export const mockFetch = (routes) => {
  const fn = vi.fn(async (url, init = {}) => {
    const path = new URL(url).pathname.replace('/api/v1', '');
    const key = `${init.method ?? 'GET'} ${path}`;
    const handler = routes[key];
    if (!handler) return jsonResponse({ error: { message: `No mock for ${key}` } }, 500);
    const result = typeof handler === 'function' ? handler(init) : handler;
    return result?.ok === undefined ? jsonResponse(result) : result;
  });
  vi.stubGlobal('fetch', fn);
  return fn;
};

export const makeClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } });

export const renderWithApp = (ui, { route = '/', path = '*', client = makeClient() } = {}) => ({
  client,
  ...render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="/research/:id" element={<p>Run page</p>} />
        </Routes>
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  ),
});

export const sample = {
  source: (n, extra = {}) => ({
    id: `s${n}`,
    url: `https://site${n}.com/a`,
    title: `Source ${n}`,
    domain: `site${n}.com`,
    publishedAt: '2025-03-01T00:00:00.000Z',
    snippet: `Snippet ${n}`,
    score: null,
    ...extra,
  }),
  claim: (id, text, extra = {}) => ({
    id,
    text,
    confidence: 0.7,
    sourceIds: [],
    evidence: { for: [], against: [] },
    notes: [],
    ...extra,
  }),
};

export const sampleReport = () => ({
  title: 'Sleep and memory',
  answer: 'Sleep helps memory [s3][s1]. Studies disagree on the size [s2].\n\n- A point [s9]',
  keyTakeaways: ['Sleep matters.'],
  limitations: ['Small studies.'],
  sections: {
    verified: [
      sample.claim('c1', 'Sleep consolidates memory.', {
        sourceIds: ['s1', 's3'],
        evidence: { for: ['s1', 's3'], against: [] },
      }),
    ],
    conflicting: [
      sample.claim('c2', 'The effect is large.', {
        confidence: 0.5,
        sourceIds: ['s2'],
        evidence: { for: ['s2'], against: ['s4'] },
      }),
    ],
    uncertain: [sample.claim('c3', 'It works for naps too.', { confidence: 0.3 })],
  },
  sources: [1, 2, 3, 4].map((n) => sample.source(n)),
});
