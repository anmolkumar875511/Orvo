import { describe, expect, it, vi } from 'vitest';
import { chunkText } from '../src/utils/chunkText.js';
import { createCache } from '../src/utils/cache.js';
import { cosine, topKBySimilarity } from '../src/utils/cosine.js';
import { getDomain, makeSource } from '../src/utils/source.js';

describe('cosine', () => {
  it('is 1 for same direction, 0 for orthogonal, -1 for opposite', () => {
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([1, 0], [-1, 0])).toBeCloseTo(-1);
  });

  it('returns 0 for a zero vector and throws on size mismatch', () => {
    expect(cosine([0, 0], [1, 1])).toBe(0);
    expect(() => cosine([1], [1, 2])).toThrow(RangeError);
  });
});

describe('topKBySimilarity', () => {
  const items = [
    { id: 'a', v: [1, 0] },
    { id: 'b', v: [0.9, 0.1] },
    { id: 'c', v: [0, 1] },
    { id: 'bad', v: [1, 0, 0] },
  ];
  const getVector = (i) => i.v;

  it('ranks, limits, and skips vectors of another size', () => {
    const out = topKBySimilarity([1, 0], items, { k: 2, getVector });
    expect(out.map((r) => r.item.id)).toEqual(['a', 'b']);
  });

  it('drops results under the minimum score', () => {
    const out = topKBySimilarity([1, 0], items, { k: 5, minScore: 0.5, getVector });
    expect(out.map((r) => r.item.id)).toEqual(['a', 'b']);
  });
});

describe('chunkText', () => {
  const paragraph = (n) => `Sentence number ${n} says something useful. `.repeat(6).trim();
  const text = Array.from({ length: 8 }, (_, i) => paragraph(i)).join('\n\n');

  it('returns nothing for empty input', () => {
    expect(chunkText('   \n\n ')).toEqual([]);
  });

  it('keeps short text as one chunk', () => {
    expect(chunkText('Hello   world.\n\nSecond one.')).toEqual(['Hello world. Second one.']);
  });

  it('keeps chunks within size plus overlap and never empty', () => {
    const chunks = chunkText(text, { size: 400, overlap: 60 });
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.length).toBeGreaterThan(0);
      expect(chunk.length).toBeLessThanOrEqual(400 + 61);
    }
  });

  it('starts each later chunk with the end of the previous one', () => {
    const chunks = chunkText(text, { size: 400, overlap: 60 });
    const previousEnd = chunks[0].slice(-30);
    expect(chunks[1].slice(0, 80)).toContain(previousEnd.split(' ').slice(-2).join(' '));
  });

  it('splits one huge paragraph and one huge word', () => {
    const long = 'word '.repeat(500);
    expect(chunkText(long, { size: 300, overlap: 0 }).every((c) => c.length <= 300)).toBe(true);
    expect(chunkText('x'.repeat(1000), { size: 300, overlap: 0 })).toHaveLength(4);
  });

  it('rejects overlap that is not smaller than size', () => {
    expect(() => chunkText('a', { size: 100, overlap: 100 })).toThrow(RangeError);
  });
});

describe('createCache', () => {
  it('expires entries after the ttl', () => {
    vi.useFakeTimers();
    const cache = createCache({ ttlMs: 1000 });
    cache.set('k', 'v');
    expect(cache.get('k')).toBe('v');
    vi.advanceTimersByTime(1001);
    expect(cache.has('k')).toBe(false);
    vi.useRealTimers();
  });

  it('drops the oldest entry when full', () => {
    const cache = createCache({ maxSize: 2 });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    expect(cache.has('a')).toBe(false);
    expect(cache.size).toBe(2);
  });
});

describe('source helpers', () => {
  it('gets the domain without www', () => {
    expect(getDomain('https://www.nih.gov/a/b')).toBe('nih.gov');
    expect(getDomain('not a url')).toBe('');
  });

  it('builds a clean source', () => {
    const s = makeSource({
      url: 'https://a.com/x',
      title: ' T ',
      snippet: 'a \n  b',
      publishedAt: '2024-05-01',
    });
    expect(s).toEqual({
      url: 'https://a.com/x',
      title: 'T',
      domain: 'a.com',
      publishedAt: '2024-05-01T00:00:00.000Z',
      snippet: 'a b',
    });
    expect(makeSource({ url: 'https://a.com', publishedAt: 'junk' }).publishedAt).toBeNull();
  });
});
