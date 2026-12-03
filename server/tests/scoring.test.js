import { describe, expect, it, vi } from 'vitest';
import { credibilityOf } from '../src/services/scoring/credibility.js';
import { detectTopicKind, freshnessOf } from '../src/services/scoring/freshness.js';
import { relabelClaims } from '../src/services/scoring/relabel.js';
import { combineScore, relevanceFromCosine } from '../src/services/scoring/score.js';
import { createSourceScorer } from '../src/services/scoring/sourceScorer.js';
import { makeContext, source } from './helpers/agentKit.js';

const tier = (url) => credibilityOf({ url, domain: new URL(url).hostname.replace(/^www\./, '') });

describe('credibilityOf', () => {
  it.each([
    ['https://www.cdc.gov/page', 'government', 0.95],
    ['https://www.nhs.gov.uk/x', 'government', 0.95],
    ['https://www.who.int/x', 'government', 0.95],
    ['https://www.mit.edu/x', 'academic', 0.9],
    ['https://www.ox.ac.uk/x', 'academic', 0.9],
    ['https://pubmed.ncbi.nlm.nih.gov/123', 'government', 0.95],
    ['https://www.nature.com/articles/x', 'peerReviewed', 0.92],
    ['https://www.reuters.com/world', 'majorNews', 0.8],
    ['https://en.wikipedia.org/wiki/X', 'reference', 0.65],
    ['https://www.example.org/x', 'organization', 0.6],
    ['https://www.acme.com/blog', 'company', 0.5],
    ['https://someone.medium.com/post', 'blog', 0.25],
    ['https://www.reddit.com/r/x', 'forum', 0.2],
    ['https://forum.example.com/t/1', 'forum', 0.2],
  ])('%s is %s', (url, expectedTier, value) => {
    expect(tier(url)).toEqual({ tier: expectedTier, value });
  });

  it('does not match a host that only ends with the same letters', () => {
    expect(tier('https://notnature.com/x').tier).toBe('company');
    expect(tier('https://mygov.com/x').tier).toBe('company');
  });

  it('trusts uploaded documents at a medium-high level', () => {
    expect(credibilityOf({ url: 'document://abc#1', domain: 'uploaded document' })).toEqual({
      tier: 'document',
      value: 0.7,
    });
  });
});

describe('freshness', () => {
  const now = Date.parse('2026-11-25T00:00:00Z');
  const daysAgo = (d) => new Date(now - d * 86_400_000).toISOString();

  it('halves after the half-life, and is 1 for today', () => {
    expect(freshnessOf({ publishedAt: daysAgo(0), now })).toBe(1);
    expect(freshnessOf({ publishedAt: daysAgo(1095), kind: 'general', now })).toBe(0.5);
    expect(freshnessOf({ publishedAt: daysAgo(45), kind: 'news', now })).toBe(0.5);
  });

  it('ages news faster than timeless topics', () => {
    const date = daysAgo(180);
    expect(freshnessOf({ publishedAt: date, kind: 'news', now })).toBeLessThan(
      freshnessOf({ publishedAt: date, kind: 'general', now }),
    );
  });

  it('uses a neutral value for an unknown or broken date, and caps future dates', () => {
    expect(freshnessOf({ publishedAt: null, now })).toBe(0.5);
    expect(freshnessOf({ publishedAt: 'not a date', now })).toBe(0.5);
    expect(freshnessOf({ publishedAt: daysAgo(-30), now })).toBe(1);
  });

  it('detects news-type questions', () => {
    expect(detectTopicKind('What is the latest news on the election?')).toBe('news');
    expect(detectTopicKind('Current price of gold today')).toBe('news');
    expect(detectTopicKind('How does sleep affect memory?')).toBe('general');
    expect(detectTopicKind()).toBe('general');
  });
});

describe('score', () => {
  it('maps cosine similarity onto 0 to 1', () => {
    expect(relevanceFromCosine(0.1)).toBe(0);
    expect(relevanceFromCosine(0.7)).toBe(1);
    expect(relevanceFromCosine(0.95)).toBe(1);
    expect(relevanceFromCosine(0.425)).toBe(0.5);
  });

  it('combines with the plan weights 0.45 / 0.35 / 0.20', () => {
    expect(combineScore({ credibility: 1, relevance: 1, freshness: 1 })).toBe(1);
    expect(combineScore({ credibility: 1, relevance: 0, freshness: 0 })).toBe(0.45);
    expect(combineScore({ credibility: 0, relevance: 1, freshness: 0 })).toBe(0.35);
    expect(combineScore({ credibility: 0, relevance: 0, freshness: 1 })).toBe(0.2);
    expect(combineScore({ credibility: 0.9, relevance: 0.8, freshness: 0.5 })).toBe(0.79);
  });

  it('rescales the weights when a part is missing', () => {
    expect(combineScore({ credibility: 0.9, relevance: null, freshness: 0.5 })).toBe(0.78);
    expect(combineScore({ credibility: 1, relevance: null, freshness: null })).toBe(1);
    expect(combineScore({ credibility: null, relevance: null, freshness: null })).toBe(0.5);
  });
});

describe('createSourceScorer', () => {
  const now = () => Date.parse('2026-11-25T00:00:00Z');
  // The goal points one way; each source text points a different way.
  const vectors = { 'goal a': [1, 0], 'goal b': [0, 1] };
  const llm = () => ({
    embed: vi.fn(async (texts) =>
      texts.map((t) => vectors[t] ?? (t.startsWith('Close') ? [1, 0.1] : [0, 1])),
    ),
  });

  const make = (overrides = {}) => [
    {
      id: 's1',
      url: 'https://www.cdc.gov/a',
      domain: 'cdc.gov',
      title: 'Close match',
      snippet: 'text',
      publishedAt: '2026-11-20T00:00:00Z',
      ...overrides,
    },
  ];

  it('scores credibility, relevance and freshness and combines them', async () => {
    const scorer = createSourceScorer({ llm: llm(), now });
    const scores = await scorer.score({
      sources: make(),
      goalOf: () => 'goal a',
      query: 'How does sleep work?',
    });

    const result = scores.get('s1');
    expect(result.credibility).toBe(0.95);
    expect(result.relevance).toBeGreaterThan(0.9);
    expect(result.freshness).toBeGreaterThan(0.95);
    expect(result.score).toBeGreaterThan(0.9);
  });

  it('gives an off-topic source a low relevance', async () => {
    const scorer = createSourceScorer({ llm: llm(), now });
    const scores = await scorer.score({
      sources: make({ title: 'Different topic' }),
      goalOf: () => 'goal a',
      query: 'q',
    });
    expect(scores.get('s1').relevance).toBe(0);
  });

  it('compares each source with the goal of its own task, embedding every text once', async () => {
    const client = llm();
    const sources = [
      ...make(),
      {
        id: 's2',
        url: 'https://www.reuters.com/b',
        domain: 'reuters.com',
        title: 'Close match',
        snippet: 'text',
        publishedAt: null,
      },
    ];
    const scorer = createSourceScorer({ llm: client, now });
    const scores = await scorer.score({
      sources,
      goalOf: (id) => (id === 's1' ? 'goal a' : 'goal b'),
      query: 'q',
    });

    expect(client.embed).toHaveBeenCalledTimes(1);
    expect(client.embed.mock.calls[0][0].slice(0, 2)).toEqual(['goal a', 'goal b']);
    expect(scores.get('s1').relevance).toBeGreaterThan(scores.get('s2').relevance);
  });

  it('falls back to credibility and freshness when embeddings fail', async () => {
    const scorer = createSourceScorer({
      llm: { embed: vi.fn().mockRejectedValue(new Error('no model')) },
      now,
    });
    const scores = await scorer.score({ sources: make(), goalOf: () => 'goal a', query: 'q' });

    const result = scores.get('s1');
    expect(result.relevance).toBeNull();
    expect(result.score).toBeGreaterThan(0.9);
  });

  it('skips the freshness of uploaded documents', async () => {
    const scorer = createSourceScorer({ llm: llm(), now });
    const doc = [
      {
        id: 's1',
        url: 'document://a#0',
        domain: 'uploaded document',
        title: 'Close notes',
        snippet: '',
        publishedAt: null,
      },
    ];
    const result = (await scorer.score({ sources: doc, goalOf: () => 'goal a', query: 'q' })).get(
      's1',
    );
    expect(result.freshness).toBeNull();
    expect(result.credibility).toBe(0.7);
  });

  it('does nothing without sources', async () => {
    const client = llm();
    const scorer = createSourceScorer({ llm: client, now });
    expect((await scorer.score({ sources: [], goalOf: () => '', query: '' })).size).toBe(0);
    expect(client.embed).not.toHaveBeenCalled();
  });
});

describe('relabelClaims', () => {
  it('relabels every claim from its evidence and the current scores', () => {
    const { context } = makeContext();
    [1, 2, 3].forEach((n) => context.registerSource(source(n)));
    context.addClaim({ text: 'Two good sources.', sourceIds: ['s1', 's2'] });
    context.addClaim({ text: 'Two weak sources.', sourceIds: ['s1', 's3'] });
    context.addClaim({ text: 'No source.' });
    context.setSourceScores('s1', { score: 0.9 });
    context.setSourceScores('s2', { score: 0.8 });
    context.setSourceScores('s3', { score: 0.05 });

    relabelClaims(context);

    expect(context.allClaims().map((c) => [c.id, c.status])).toEqual([
      ['c1', 'verified'],
      ['c2', 'uncertain'],
      ['c3', 'uncertain'],
    ]);
  });
});
