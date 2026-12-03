import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOCUMENTS } from '../src/config/constants.js';
import { createDocumentService } from '../src/services/documents/documentService.js';
import { createDocRetrievalTool } from '../src/services/tools/docRetrieval.js';

// Tiny fake embedding: one dimension per topic word.
const WORDS = ['sleep', 'memory', 'coffee', 'budget'];
const vectorOf = (text) => WORDS.map((w) => (text.toLowerCase().includes(w) ? 1 : 0));

const makeFakes = () => {
  const store = [];
  const repo = {
    create: vi.fn(async (data) => {
      const doc = { _id: `id${store.length + 1}`, uploadedAt: new Date(), ...data };
      store.push(doc);
      return doc;
    }),
    list: vi.fn(async () => store.map(({ chunks: _c, ...rest }) => rest)),
    chunksFor: vi.fn(async (ids) => store.filter((d) => !ids?.length || ids.includes(d._id))),
    remove: vi.fn(async (id) => {
      const i = store.findIndex((d) => d._id === id);
      return i === -1 ? null : store.splice(i, 1)[0];
    }),
  };
  const llm = { embed: vi.fn(async (texts) => texts.map(vectorOf)) };
  const extract = vi.fn(async ({ buffer }) => buffer.toString('utf8'));
  return { store, repo, llm, extract };
};

const bytes = (text) => Buffer.from(text);

let fakes;
let service;

beforeEach(() => {
  fakes = makeFakes();
  service = createDocumentService(fakes);
});

describe('ingest', () => {
  it('chunks, embeds and stores a document', async () => {
    const text = ['Sleep helps memory.', 'Coffee delays sleep.'].join('\n\n');
    const doc = await service.ingest({
      name: 'notes.txt',
      buffer: bytes(text),
      mimeType: 'text/plain',
    });

    expect(doc).toMatchObject({ name: 'notes.txt', chunkCount: 1, size: text.length });
    expect(doc.chunks[0].embedding).toEqual([1, 1, 1, 0]);
    expect(fakes.llm.embed).toHaveBeenCalledTimes(1);
  });

  it('embeds in batches', async () => {
    const paragraphs = Array.from({ length: DOCUMENTS.EMBED_BATCH + 5 }, (_, i) =>
      `Paragraph ${i} about sleep. `.repeat(30).trim(),
    );
    await service.ingest({ name: 'big.txt', buffer: bytes(paragraphs.join('\n\n')) });
    expect(fakes.llm.embed.mock.calls.length).toBeGreaterThan(1);
    expect(fakes.llm.embed.mock.calls[0][0].length).toBeLessThanOrEqual(DOCUMENTS.EMBED_BATCH);
  });

  it('rejects files without readable text', async () => {
    await expect(service.ingest({ name: 'scan.pdf', buffer: bytes('   ') })).rejects.toMatchObject({
      statusCode: 422,
      code: 'EMPTY_DOCUMENT',
    });
    expect(fakes.repo.create).not.toHaveBeenCalled();
  });

  it('rejects documents with too many chunks', async () => {
    const huge = Array.from(
      { length: DOCUMENTS.MAX_CHUNKS + 10 },
      (_, i) => `P${i} ${'x'.repeat(900)}`,
    );
    await expect(
      service.ingest({ name: 'huge.txt', buffer: bytes(huge.join('\n\n')) }),
    ).rejects.toMatchObject({ statusCode: 413, code: 'DOCUMENT_TOO_LONG' });
    expect(fakes.llm.embed).not.toHaveBeenCalled();
  });

  it('fails if the embedding API returns the wrong number of vectors', async () => {
    fakes.llm.embed.mockResolvedValue([]);
    await expect(
      service.ingest({ name: 'a.txt', buffer: bytes('Some text.') }),
    ).rejects.toMatchObject({
      code: 'LLM_ERROR',
    });
  });
});

describe('search', () => {
  beforeEach(async () => {
    await service.ingest({ name: 'health.txt', buffer: bytes('Sleep and memory are linked.') });
    await service.ingest({ name: 'money.txt', buffer: bytes('Set a monthly budget early.') });
  });

  it('returns the best passage first, in source shape with a score', async () => {
    const results = await service.search({ query: 'how does sleep affect memory' });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      title: 'health.txt',
      domain: 'uploaded document',
      url: 'document://id1#0',
      snippet: 'Sleep and memory are linked.',
      documentId: 'id1',
      chunkIndex: 0,
      score: 1,
    });
  });

  it('can be limited to chosen documents', async () => {
    const results = await service.search({ query: 'budget', documentIds: ['id2'] });
    expect(results.map((r) => r.title)).toEqual(['money.txt']);
    expect(await service.search({ query: 'budget', documentIds: ['id1'] })).toEqual([]);
  });

  it('skips the embedding call when there are no documents', async () => {
    const empty = makeFakes();
    const svc = createDocumentService(empty);
    expect(await svc.search({ query: 'anything' })).toEqual([]);
    expect(empty.llm.embed).not.toHaveBeenCalled();
  });

  it('ignores passages below the minimum score', async () => {
    expect(await service.search({ query: 'quantum physics' })).toEqual([]);
  });
});

describe('list and remove', () => {
  it('lists without chunks', async () => {
    await service.ingest({ name: 'a.txt', buffer: bytes('Hello sleep.') });
    const docs = await service.list();
    expect(docs).toHaveLength(1);
    expect(docs[0].chunks).toBeUndefined();
  });

  it('removes a document, or reports 404', async () => {
    await service.ingest({ name: 'a.txt', buffer: bytes('Hello sleep.') });
    await expect(service.remove('id1')).resolves.toBeUndefined();
    await expect(service.remove('id1')).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('docRetrieval tool', () => {
  it('passes input to the service and wraps results', async () => {
    const documentService = { search: vi.fn().mockResolvedValue([{ title: 'x' }]) };
    const tool = createDocRetrievalTool({ documentService });

    const out = await tool.execute(tool.schema.parse({ query: 'sleep' }));

    expect(documentService.search).toHaveBeenCalledWith({
      query: 'sleep',
      topK: DOCUMENTS.DEFAULT_TOP_K,
      documentIds: undefined,
    });
    expect(out).toEqual({ query: 'sleep', results: [{ title: 'x' }] });
    expect(tool.summarize(out)).toBe('1 passages');
  });
});
