import { describe, expect, it } from 'vitest';
import { splitCitations } from '../src/utils/citations.js';
import { formatBytes, formatDuration, timeAgo } from '../src/utils/format.js';
import { QUERY_LIMITS, validateQuery } from '../src/utils/query.js';
import { buildReferences } from '../src/utils/references.js';
import { sample } from './helpers/kit.jsx';

describe('splitCitations', () => {
  it('splits text around citations', () => {
    expect(splitCitations('Sleep helps [s1] a lot.')).toEqual([
      'Sleep helps ',
      { ids: ['s1'] },
      ' a lot.',
    ]);
  });

  it('handles back-to-back and grouped citations', () => {
    expect(splitCitations('Fact [s1][s2, s4].')).toEqual([
      'Fact ',
      { ids: ['s1'] },
      { ids: ['s2'] },
      { ids: ['s4'] },
      '.',
    ]);
  });

  it('leaves other brackets alone', () => {
    expect(splitCitations('See [1] and [link](x).')).toEqual(['See [1] and [link](x).']);
    expect(splitCitations('')).toEqual([]);
  });
});

describe('buildReferences', () => {
  const sources = [1, 2, 3, 4].map((n) => sample.source(n));

  it('numbers sources by first use in the answer, then the rest by label', () => {
    const { list, numberOf } = buildReferences({ answer: 'A [s3] B [s1] C [s3].', sources });
    expect(list.map((r) => [r.number, r.source.id])).toEqual([
      [1, 's3'],
      [2, 's1'],
      [3, 's2'],
      [4, 's4'],
    ]);
    expect(numberOf('s1')).toBe(2);
  });

  it('ignores labels that are not real sources', () => {
    const { list, numberOf } = buildReferences({ answer: 'A [s9]', sources: sources.slice(0, 1) });
    expect(list).toHaveLength(1);
    expect(numberOf('s9')).toBeNull();
  });

  it('works with no answer', () => {
    expect(buildReferences({ sources }).list.map((r) => r.source.id)).toEqual([
      's1',
      's2',
      's3',
      's4',
    ]);
    expect(buildReferences({}).list).toEqual([]);
  });

  it('does not mistake words like "uses10" for labels', () => {
    expect(buildReferences({ answer: 'focuses1 here', sources }).list[0].source.id).toBe('s1');
  });
});

describe('format helpers', () => {
  it('says how long ago', () => {
    const now = new Date('2026-11-25T12:00:00Z').getTime();
    const ago = (ms) => timeAgo(new Date(now - ms).toISOString(), now);
    expect(ago(10_000)).toBe('just now');
    expect(ago(5 * 60_000)).toBe('5 min ago');
    expect(ago(3 * 3_600_000)).toBe('3 h ago');
    expect(ago(2 * 86_400_000)).toBe('2 d ago');
    expect(ago(30 * 86_400_000)).toMatch(/2026/);
  });

  it('formats durations and sizes', () => {
    expect(formatDuration(1500)).toBe('1.5 s');
    expect(formatDuration(125_000)).toBe('2 min 5 s');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('validateQuery', () => {
  it('uses the same limits as the server', () => {
    expect(QUERY_LIMITS).toEqual({ min: 5, max: 1000 });
    expect(validateQuery('   hi  ')).toMatch(/at least 5/);
    expect(validateQuery('x'.repeat(1001))).toMatch(/under 1000/);
    expect(validateQuery('A fine question')).toBeNull();
  });
});
