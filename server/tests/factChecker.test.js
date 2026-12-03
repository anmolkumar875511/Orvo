import { describe, expect, it } from 'vitest';
import { FactChecker, selectClaims } from '../src/services/agents/factChecker.js';
import {
  fakeTools,
  final,
  makeContext,
  scriptedLlm,
  source,
  useTools,
} from './helpers/agentKit.js';

const task = { id: 'fc', agent: 'factChecker', dependsOn: [] };
const check = (claimId, verdict, extra = {}) => ({
  claimId,
  verdict,
  supportIds: [],
  contradictIds: [],
  ...extra,
});

// s1, s2 from the researcher (sites 1, 2). c1 has one source, c2 has none, c3 has one.
const seed = () => {
  const made = makeContext();
  const { context } = made;
  ['s1', 's2'].forEach((_, i) => context.registerSource(source(i + 1)));
  context.addClaim({ text: 'Claim one.', sourceIds: ['s1'], taskId: 't1' });
  context.addClaim({ text: 'Claim two.', sourceIds: [], taskId: 't1' });
  context.addClaim({ text: 'Claim three.', sourceIds: ['s2'], taskId: 't1' });
  return made;
};

describe('selectClaims', () => {
  it('puts the least supported claims first', () => {
    const { context } = seed();
    expect(selectClaims(task, context).map((c) => c.id)).toEqual(['c2', 'c1', 'c3']);
  });

  it('limits the batch and respects explicit claim ids', () => {
    const { context } = makeContext();
    for (let i = 0; i < 12; i += 1) context.addClaim({ text: `Fact number ${i}` });
    expect(selectClaims(task, context)).toHaveLength(8);
    expect(selectClaims({ ...task, claimIds: ['c3', 'c4'] }, context).map((c) => c.id)).toEqual([
      'c3',
      'c4',
    ]);
  });

  it('reads claims from the tasks it depends on', () => {
    const { context } = seed();
    context.setOutput('t1', { claims: [{ id: 'c3' }] }, 'researcher');
    expect(selectClaims({ ...task, dependsOn: ['t1'] }, context).map((c) => c.id)).toEqual(['c3']);
  });
});

describe('FactChecker', () => {
  it('labels claims in code from the evidence the model reports', async () => {
    const llm = scriptedLlm([
      useTools({ tool: 'webSearch', input: { query: 'check' } }),
      final({
        checks: [
          check('c1', 'supported', { supportIds: ['s3'] }), // s1 + new site3 -> verified
          check('c2', 'unverified', { supportIds: ['s3'] }), // ignored: unverified
          check('c3', 'contradicted', { contradictIds: ['s4'] }), // own s2 vs s4 -> conflicting
        ],
        notes: [],
      }),
    ]);
    const agent = new FactChecker({
      llm,
      tools: fakeTools({ search: [source(3), source(4)] }),
    });
    const { context, published } = seed();

    const result = await agent.run(task, context);

    const status = Object.fromEntries(result.claims.map((c) => [c.id, c.status]));
    expect(status).toEqual({ c1: 'verified', c2: 'uncertain', c3: 'conflicting' });
    expect(context.getClaim('c1')).toMatchObject({
      status: 'verified',
      confidence: 0.7,
      sourceIds: ['s1', 's3'],
      evidence: { for: ['s1', 's3'], against: [] },
    });
    expect(context.getClaim('c3').evidence).toEqual({ for: ['s2'], against: ['s4'] });
    expect(result.findings).toBe('Checked 3 of 3 claims: 1 verified, 1 conflicting, 1 uncertain.');
    expect(published.at(-1)).toEqual({
      type: 'factcheck:result',
      agent: 'factChecker',
      payload: { checked: 3, verified: 1, conflicting: 1, uncertain: 1 },
    });
  });

  it('does not accept a made-up source as proof', async () => {
    const llm = scriptedLlm([
      final({ checks: [check('c1', 'supported', { supportIds: ['s99'] })], notes: [] }),
    ]);
    const agent = new FactChecker({ llm, tools: fakeTools() });
    const { context } = seed();

    await agent.run(task, context);

    expect(context.getClaim('c1')).toMatchObject({ status: 'uncertain', sourceIds: ['s1'] });
  });

  it('does not let one site count twice', async () => {
    const llm = scriptedLlm([
      final({ checks: [check('c1', 'supported', { supportIds: ['s5'] })], notes: [] }),
    ]);
    const agent = new FactChecker({ llm, tools: fakeTools() });
    const { context } = seed();
    context.registerSource(source(1, { url: 'https://site1.com/another-page' })); // s3, same site as s1
    context.registerSource(source(9)); // s4
    context.registerSource(source(1, { url: 'https://site1.com/third-page' })); // s5

    await agent.run(task, context);

    expect(context.getClaim('c1').status).toBe('uncertain');
  });

  it('ignores checks for unknown claims, repeats, and reports skipped claims', async () => {
    const llm = scriptedLlm([
      final({
        checks: [
          check('c9', 'supported'),
          check('c1', 'unverified', { note: 'Nothing found.' }),
          check('c1', 'supported', { supportIds: ['s2'] }),
        ],
        notes: ['Search was thin.'],
      }),
    ]);
    const agent = new FactChecker({ llm, tools: fakeTools() });
    const { context } = seed();

    const result = await agent.run(task, context);

    expect(result.claims.map((c) => c.id)).toEqual(['c1']);
    expect(context.getClaim('c1')).toMatchObject({
      status: 'uncertain',
      notes: ['Nothing found.'],
    });
    expect(result.notes).toEqual(['Search was thin.', '2 claim(s) were not checked.']);
  });

  it('skips the model when there is nothing to check', async () => {
    const llm = scriptedLlm([]);
    const agent = new FactChecker({ llm, tools: fakeTools() });
    const result = await agent.run(task, makeContext().context);

    expect(result.findings).toBe('There were no claims to check.');
    expect(llm.chatJson).not.toHaveBeenCalled();
  });

  it('shows claims with their current sources and status in the prompt', async () => {
    const llm = scriptedLlm([final({ checks: [] })]);
    const agent = new FactChecker({ llm, tools: fakeTools() });
    await agent.run(task, seed().context);

    expect(llm.calls[0][1].content).toContain('[c1] Claim one. (sources: s1; status: uncertain)');
    expect(llm.calls[0][1].content).toContain(
      '[c2] Claim two. (sources: no source; status: uncertain)',
    );
  });
});
