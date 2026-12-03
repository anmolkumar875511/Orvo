import { describe, expect, it } from 'vitest';
import { buildFallbackReport } from '../src/services/agents/report.js';
import { makeContext, source } from './helpers/agentKit.js';

describe('buildFallbackReport', () => {
  const seed = () => {
    const { context } = makeContext();
    context.registerSource(source(1));
    context.registerSource(source(2));
    context.addClaim({ text: 'Verified fact.', sourceIds: ['s1', 's2'] });
    context.addClaim({ text: 'Disputed fact.', sourceIds: ['s1'] });
    context.addClaim({ text: 'Weak fact.' });
    context.updateClaim('c1', { status: 'verified', confidence: 0.7 });
    context.updateClaim('c2', { status: 'conflicting', confidence: 0.5 });
    return context;
  };

  it('lists the claims by label with citations and states why no summary was written', () => {
    const context = seed();
    const report = buildFallbackReport({
      query: 'Does sleep help?',
      claims: context.allClaims(),
      getSource: context.getSource,
      hasSource: context.hasSource,
      reason: 'run budget reached',
    });

    expect(report.title).toBe('Findings: Does sleep help?');
    expect(report.answer).toContain('could not be produced (run budget reached)');
    expect(report.answer).toContain('**Verified**\n- Verified fact. [s1][s2]');
    expect(report.answer).toContain('**Sources disagree**\n- Disputed fact. [s1]');
    expect(report.answer).toContain('**Uncertain**\n- Weak fact.');
    expect(report.keyTakeaways).toEqual(['Verified fact.']);
    expect(report.limitations).toEqual([
      'The summary was built without the language model: run budget reached.',
    ]);
    expect(report.sections.verified).toHaveLength(1);
    expect(report.sources.map((s) => s.id).sort()).toEqual(['s1', 's2']);
  });

  it('copes with no claims', () => {
    const { context } = makeContext();
    const report = buildFallbackReport({
      query: 'q',
      claims: [],
      getSource: context.getSource,
      hasSource: context.hasSource,
      reason: 'x',
    });
    expect(report.sections).toEqual({ verified: [], conflicting: [], uncertain: [] });
  });
});
