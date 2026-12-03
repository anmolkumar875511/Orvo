import { describe, expect, it } from 'vitest';
import {
  clip,
  extractCitations,
  formatToolOutput,
  sanitizeCitations,
} from '../src/services/agents/format.js';
import { makeContext, source } from './helpers/agentKit.js';

describe('formatToolOutput', () => {
  it('labels search results and registers them as sources', () => {
    const { context } = makeContext();
    const text = formatToolOutput({ results: [source(1), source(2)] }, context);

    expect(text).toContain('[s1] Title 1 — site1.com, 2025-03-01');
    expect(text).toContain('    Snippet 2');
    expect(context.allSources().map((s) => s.id)).toEqual(['s1', 's2']);
  });

  it('shows the match score for document passages', () => {
    const { context } = makeContext();
    const text = formatToolOutput({ results: [{ ...source(1), score: 0.82 }] }, context);
    expect(text).toContain('(match 0.82)');
    // The passage match is shown to the model only; it is not the source score.
    expect(context.allSources()[0].score).toBeNull();
  });

  it('handles empty results, calculator output and other shapes', () => {
    const { context } = makeContext();
    expect(formatToolOutput({ results: [] }, context)).toBe('No results.');
    expect(formatToolOutput({ expression: '2+2', result: '4' }, context)).toBe('2+2 = 4');
    expect(formatToolOutput({ a: 1 }, context)).toBe('{"a":1}');
  });
});

describe('sanitizeCitations', () => {
  const has = (id) => ['s1', 's2'].includes(id);

  it('keeps real labels and removes unknown ones', () => {
    expect(sanitizeCitations('Sleep helps [s1] and more [s9].', has)).toBe(
      'Sleep helps [s1] and more.',
    );
  });

  it('trims a grouped citation to the real labels', () => {
    expect(sanitizeCitations('Fact [s1, s7, s2].', has)).toBe('Fact [s1, s2].');
  });

  it('extracts labels', () => {
    expect(extractCitations('A [s1][s3] and s12.')).toEqual(['s1', 's3', 's12']);
  });
});

describe('clip', () => {
  it('shortens long text and marks it', () => {
    expect(clip('abcdef', 3)).toBe('abc\n[truncated]');
    expect(clip('abc', 3)).toBe('abc');
  });
});
