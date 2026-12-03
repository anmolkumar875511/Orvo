import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryService } from '../src/services/memory/memoryService.js';
import { AppError } from '../src/utils/AppError.js';

const WORDS = ['sleep', 'memory', 'coffee', 'budget'];
const vectorOf = (text) => WORDS.map((w) => (text.toLowerCase().includes(w) ? 1 : 0));

let store;
let repo;
let llm;
let service;
let assertDb;

const stored = (id, query, summary, extra = {}) => ({
  _id: id,
  researchId: `r-${id}`,
  query,
  summary,
  topics: ['t'],
  embedding: vectorOf(`${query}\n${summary}`),
  createdAt: new Date('2026-11-20'),
  ...extra,
});

beforeEach(() => {
  store = [];
  repo = {
    create: vi.fn(async (data) => {
      store.push({ _id: `m${store.length + 1}`, createdAt: new Date(), ...data });
      return store.at(-1);
    }),
    list: vi.fn(async () => store.map(({ embedding: _e, ...rest }) => rest)),
    candidates: vi.fn(async () => store),
    remove: vi.fn(async (id) => {
      const i = store.findIndex((m) => m._id === id);
      return i === -1 ? null : store.splice(i, 1)[0];
    }),
  };
  llm = { embed: vi.fn(async (texts) => texts.map(vectorOf)) };
  assertDb = vi.fn();
  service = createMemoryService({ repo, llm, assertDb });
});

describe('remember', () => {
  it('saves the summary with an embedding of the question and summary', async () => {
    await service.remember({
      researchId: 'r1',
      query: 'Does sleep help memory?',
      report: { summary: 'Sleep helps memory.', topics: ['sleep', 'memory'] },
    });

    expect(llm.embed).toHaveBeenCalledWith(['Does sleep help memory?\nSleep helps memory.']);
    expect(store[0]).toMatchObject({
      researchId: 'r1',
      query: 'Does sleep help memory?',
      summary: 'Sleep helps memory.',
      topics: ['sleep', 'memory'],
      embedding: [1, 1, 0, 0],
    });
  });

  it('saves nothing when the report has no summary', async () => {
    expect(
      await service.remember({ researchId: 'r1', query: 'q', report: { summary: null } }),
    ).toBeNull();
    expect(llm.embed).not.toHaveBeenCalled();
    expect(store).toEqual([]);
  });
});

describe('recall', () => {
  beforeEach(() => {
    store.push(
      stored('m1', 'How does sleep help memory?', 'Sleep consolidates memory.'),
      stored('m2', 'Best budget for coffee shops', 'A budget plan.'),
      stored('m3', 'Sleep and coffee', 'Coffee delays sleep.'),
    );
  });

  it('returns the closest earlier research first, with a score', async () => {
    const found = await service.recall({ query: 'Is sleep important for memory?' });

    expect(found[0]).toMatchObject({
      id: 'm1',
      researchId: 'r-m1',
      summary: 'Sleep consolidates memory.',
    });
    expect(found[0].score).toBeGreaterThan(0.9);
    expect(found.map((m) => m.id)).not.toContain('m2');
  });

  it('returns at most three', async () => {
    for (let i = 4; i < 9; i += 1) store.push(stored(`m${i}`, `Sleep study ${i}`, 'Sleep memory.'));
    expect(await service.recall({ query: 'sleep memory' })).toHaveLength(3);
  });

  it('ignores anything under the similarity threshold', async () => {
    expect(await service.recall({ query: 'a totally unrelated question' })).toEqual([]);
  });

  it('does not give a question its own earlier answer back', async () => {
    const found = await service.recall({ query: '  how does SLEEP help memory?  ' });
    expect(found.map((m) => m.id)).not.toContain('m1');
  });

  it('skips the embedding call when there is nothing saved', async () => {
    store.length = 0;
    expect(await service.recall({ query: 'sleep' })).toEqual([]);
    expect(llm.embed).not.toHaveBeenCalled();
  });
});

describe('list and remove', () => {
  it('lists without embeddings and needs a database', async () => {
    store.push(stored('m1', 'q', 's'));
    const items = await service.list();
    expect(items[0].embedding).toBeUndefined();
    expect(assertDb).toHaveBeenCalled();
  });

  it('removes a memory, or reports 404', async () => {
    store.push(stored('m1', 'q', 's'));
    await expect(service.remove('m1')).resolves.toBeUndefined();
    await expect(service.remove('m1')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('refuses without a database', async () => {
    assertDb.mockImplementation(() => {
      throw new AppError('Database is not connected', 503, { code: 'DB_UNAVAILABLE' });
    });
    await expect(service.list()).rejects.toMatchObject({ statusCode: 503 });
    await expect(service.remove('m1')).rejects.toMatchObject({ statusCode: 503 });
  });
});
