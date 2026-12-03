import { describe, expect, it } from 'vitest';
import { normalizeUrl } from '../src/services/orchestrator/runContext.js';
import { makeContext, source } from './helpers/agentKit.js';

describe('normalizeUrl', () => {
  it('ignores www, hash, trailing slash and tracking params', () => {
    expect(normalizeUrl('https://www.Example.com/a/?utm_source=x&id=2#top')).toBe(
      'https://example.com/a?id=2',
    );
    expect(normalizeUrl('https://example.com/')).toBe('https://example.com');
    expect(normalizeUrl('https://example.com/a/')).toBe('https://example.com/a');
  });

  it('keeps document urls (the hash is the chunk number)', () => {
    expect(normalizeUrl('document://abc#3')).toBe('document://abc#3');
  });

  it('returns the input when it is not a url', () => {
    expect(normalizeUrl('nope')).toBe('nope');
  });
});

describe('sources', () => {
  it('gives numbered labels and reuses one label per page', () => {
    const { context } = makeContext();
    const a = context.registerSource(source(1));
    const b = context.registerSource(source(2));
    const again = context.registerSource(source(1, { url: 'https://www.site1.com/page#frag' }));
    expect([a, b, again]).toEqual(['s1', 's2', 's1']);
    expect(context.allSources()).toHaveLength(2);
    expect(context.hasSource('s2')).toBe(true);
    expect(context.hasSource('s9')).toBe(false);
  });
});

describe('claims', () => {
  it('adds uncertain claims, keeps only real sources, and publishes claim:added', () => {
    const { context, published } = makeContext();
    context.registerSource(source(1));

    const claim = context.addClaim({
      text: 'Sleep helps memory.',
      sourceIds: ['s1', 's9'],
      taskId: 't1',
      agent: 'researcher',
    });

    expect(claim).toMatchObject({ id: 'c1', status: 'uncertain', sourceIds: ['s1'], taskId: 't1' });
    expect(published).toEqual([
      {
        type: 'claim:added',
        agent: 'researcher',
        payload: { id: 'c1', text: 'Sleep helps memory.', sourceIds: ['s1'], taskId: 't1' },
      },
    ]);
  });

  it('merges a repeated claim instead of adding it twice', () => {
    const { context, published } = makeContext();
    context.registerSource(source(1));
    context.registerSource(source(2));

    context.addClaim({ text: 'Sleep helps memory.', sourceIds: ['s1'] });
    const merged = context.addClaim({ text: '  sleep HELPS memory ', sourceIds: ['s2'] });

    expect(context.allClaims()).toHaveLength(1);
    expect(merged.sourceIds).toEqual(['s1', 's2']);
    expect(published).toHaveLength(1);
  });

  it('returns copies, so callers cannot change stored claims', () => {
    const { context } = makeContext();
    const claim = context.addClaim({ text: 'A fact.' });
    claim.status = 'verified';
    expect(context.getClaim('c1').status).toBe('uncertain');
  });

  it('updates a claim, or returns null for an unknown id', () => {
    const { context } = makeContext();
    context.addClaim({ text: 'A fact.' });
    expect(context.updateClaim('c1', { status: 'verified' }).status).toBe('verified');
    expect(context.updateClaim('c9', {})).toBeNull();
    expect(context.getClaim('c9')).toBeNull();
  });
});

describe('task outputs', () => {
  it('lets a task read its dependencies, or everything when it has none', () => {
    const { context } = makeContext();
    context.setOutput('t1', { findings: 'one' }, 'researcher');
    context.setOutput('t2', { findings: 'two' }, 'researcher');

    expect(context.inputsFor({ dependsOn: ['t2'] }).map((o) => o.taskId)).toEqual(['t2']);
    expect(context.inputsFor({ dependsOn: [] }).map((o) => o.taskId)).toEqual(['t1', 't2']);
    expect(context.inputsFor({ dependsOn: ['t9'] })).toEqual([]);
  });
});
