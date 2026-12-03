import { describe, expect, it } from 'vitest';
import { independenceKey, labelClaim } from '../src/services/agents/claimStatus.js';
import { source } from './helpers/agentKit.js';

const scored = (n, score, extra = {}) => ({ ...source(n, extra), score });

const sources = {
  s1: scored(1, 0.9),
  s2: scored(2, 0.8),
  s3: scored(3, 0.7),
  weak: scored(4, 0.2),
  weak2: scored(5, 0.3),
  s1b: scored(1, 0.6, { url: 'https://site1.com/other' }),
  plain: source(6), // no score yet
  plain2: source(7),
  d1: { url: 'document://abc#0', domain: 'uploaded document', score: 0.7 },
  d2: { url: 'document://abc#5', domain: 'uploaded document', score: 0.7 },
  d3: { url: 'document://xyz#0', domain: 'uploaded document', score: 0.7 },
};
const sourceOf = (id) => sources[id];
const label = (supportIds, contradictIds = []) =>
  labelClaim({ supportIds, contradictIds, sourceOf });

describe('verified', () => {
  it('needs two independent sites with a high enough average score', () => {
    expect(label(['s1', 's2'])).toEqual({ status: 'verified', confidence: 0.84 });
  });

  it('is more confident with better sources and with more of them', () => {
    expect(label(['s1', 's2']).confidence).toBeGreaterThan(label(['s2', 's3']).confidence);
    expect(label(['s1', 's2', 's3']).confidence).toBeGreaterThan(
      label(['s1', 's2']).confidence - 0.01,
    );
  });

  it('never goes above 0.97', () => {
    const many = { ...sources };
    ['a', 'b', 'c', 'd'].forEach((k, i) => {
      many[k] = scored(10 + i, 1);
    });
    expect(
      labelClaim({
        supportIds: ['a', 'b', 'c', 'd'],
        contradictIds: [],
        sourceOf: (id) => many[id],
      }).confidence,
    ).toBeLessThanOrEqual(0.97);
  });

  it('treats sources without a score as 0.5, so it works before scoring', () => {
    expect(label(['plain', 'plain2'])).toEqual({ status: 'verified', confidence: 0.7 });
  });
});

describe('uncertain', () => {
  it('stays uncertain when two sites are both weak', () => {
    expect(label(['weak', 'weak2']).status).toBe('uncertain');
  });

  it('stays uncertain with one site, and a better site means more confidence', () => {
    expect(label(['s1']).status).toBe('uncertain');
    expect(label(['s1']).confidence).toBeGreaterThan(label(['weak']).confidence);
    expect(label(['s1']).confidence).toBeLessThanOrEqual(0.5);
  });

  it('does not count two pages of one site as independent', () => {
    expect(label(['s1', 's1b']).status).toBe('uncertain');
  });

  it('treats each uploaded document as one source, not each passage', () => {
    expect(label(['d1', 'd2']).status).toBe('uncertain');
    expect(label(['d1', 'd3']).status).toBe('verified');
    expect(independenceKey(sources.d1)).toBe('document://abc');
  });

  it('has the lowest confidence with no support, or only opposing sources', () => {
    expect(label([])).toEqual({ status: 'uncertain', confidence: 0.1 });
    expect(label([], ['s3'])).toEqual({ status: 'uncertain', confidence: 0.1 });
  });

  it('ignores unknown source ids', () => {
    expect(label(['s1', 'zzz']).status).toBe('uncertain');
  });
});

describe('conflicting', () => {
  it('needs credible sources on both sides', () => {
    expect(label(['s1', 's2'], ['s3']).status).toBe('conflicting');
  });

  it('shows how strong each side is', () => {
    const balanced = label(['s2'], ['s2b']).confidence;
    expect(label(['s1', 's2'], ['s3']).confidence).toBeGreaterThan(
      label(['s3'], ['s1', 's2']).confidence,
    );
    expect(balanced).toBeGreaterThanOrEqual(0.2);
  });

  it('keeps the confidence between 0.2 and 0.8', () => {
    const { confidence } = label(['s1', 's2', 's3'], ['plain']);
    expect(confidence).toBeLessThanOrEqual(0.8);
    expect(label(['plain'], ['s1', 's2', 's3']).confidence).toBeGreaterThanOrEqual(0.2);
  });

  it('is not a conflict when the opposing source is not credible', () => {
    expect(label(['s1', 's2'], ['weak']).status).toBe('verified');
    expect(label(['s1'], ['weak']).status).toBe('uncertain');
  });

  it('is not a conflict when only weak sources support the claim', () => {
    expect(label(['weak'], ['s1']).status).toBe('uncertain');
  });
});
