import { describe, expect, it } from 'vitest';
import { Critic, normalizeCritique } from '../src/services/agents/critic.js';
import { criticOutputSchema } from '../src/validators/agent.validator.js';
import {
  fakeTools,
  final,
  makeContext,
  scriptedLlm,
  source,
  useTools,
} from './helpers/agentKit.js';

const task = {
  id: 'critic-r1',
  agent: 'critic',
  goal: 'Challenge',
  dependsOn: ['verify'],
  round: 1,
};

const seed = () => {
  const made = makeContext();
  const { context } = made;
  [1, 2].forEach((n) => context.registerSource(source(n)));
  context.addClaim({ text: 'Claim one.', sourceIds: ['s1'] });
  context.addClaim({ text: 'Claim two.', sourceIds: [] });
  return made;
};

const parse = (value) => criticOutputSchema.parse(value);

describe('normalizeCritique', () => {
  it('keeps only claim ids that exist, in conflicts and weak claims', () => {
    const { context } = seed();
    const critique = normalizeCritique(
      parse({
        gaps: ['No data on children.'],
        conflicts: [{ description: 'A vs B', claimIds: ['c1', 'c9', '[c2]'] }],
        weakClaims: [
          { claimId: 'c2', reason: 'No source' },
          { claimId: 'c9', reason: 'Ghost' },
        ],
      }),
      context,
    );

    expect(critique.conflicts).toEqual([{ description: 'A vs B', claimIds: ['c1', 'c2'] }]);
    expect(critique.weakClaims).toEqual([{ claimId: 'c2', reason: 'No source' }]);
    expect(critique.gaps).toEqual(['No data on children.']);
  });

  it('allows at most three follow-ups', () => {
    const { context } = seed();
    const followUpTasks = Array.from({ length: 5 }, (_, i) => ({
      agent: 'researcher',
      goal: `Question ${i}`,
    }));
    expect(normalizeCritique(parse({ followUpTasks }), context).followUps).toHaveLength(3);
  });

  it('keeps a fact-check request only when it names real claims', () => {
    const { context } = seed();
    const { followUps } = normalizeCritique(
      parse({
        followUpTasks: [
          { agent: 'factChecker', goal: 'Re-check', claimIds: ['c1', 'c9'] },
          { agent: 'factChecker', goal: 'Re-check nothing', claimIds: ['c9'] },
          { agent: 'researcher', goal: 'Find more', claimIds: ['c1'] },
        ],
      }),
      context,
    );
    expect(followUps).toEqual([
      { agent: 'factChecker', goal: 'Re-check', claimIds: ['c1'] },
      { agent: 'researcher', goal: 'Re-check nothing', claimIds: [] },
      { agent: 'researcher', goal: 'Find more', claimIds: [] },
    ]);
  });

  it('returns an empty critique for empty output', () => {
    expect(normalizeCritique(parse({}), seed().context)).toEqual({
      gaps: [],
      conflicts: [],
      weakClaims: [],
      followUps: [],
    });
  });
});

describe('criticOutputSchema', () => {
  it('accepts a full critique and fills defaults', () => {
    expect(parse({}).followUpTasks).toEqual([]);
    expect(
      parse({ followUpTasks: [{ agent: 'factChecker', goal: 'x', claimIds: ['[c1]'] }] })
        .followUpTasks[0].claimIds,
    ).toEqual(['c1']);
  });

  it('rejects follow-ups for agents the Critic may not use', () => {
    expect(
      criticOutputSchema.safeParse({ followUpTasks: [{ agent: 'summarizer', goal: 'x' }] }).success,
    ).toBe(false);
    expect(
      criticOutputSchema.safeParse({ followUpTasks: [{ agent: 'researcher', goal: '' }] }).success,
    ).toBe(false);
  });
});

describe('Critic agent', () => {
  it('may only search the web, and sees claims, sources with scores and earlier rounds', async () => {
    const llm = scriptedLlm([final({})]);
    const { context } = seed();
    context.setSourceScores('s1', { score: 0.82 });
    context.addCritique({
      round: 1,
      taskId: 'critic-r1',
      gaps: ['Old gap'],
      conflicts: [],
      weakClaims: [],
      followUps: [{ id: 'r1-f1', agent: 'researcher', goal: 'Old follow-up', status: 'done' }],
    });
    const agent = new Critic({ llm, tools: fakeTools() });

    await agent.run({ ...task, round: 2 }, context);

    const [system, user] = llm.calls[0];
    expect(system.content).toContain('You are the Critic');
    expect(system.content).toContain('"name":"webSearch"');
    expect(system.content).not.toContain('"name":"calculator"');
    expect(user.content).toContain('review round 2');
    expect(user.content).toContain('[c1] Claim one.');
    expect(user.content).toContain('[s1] site1.com (score 0.82)');
    expect(user.content).toContain('Old gap');
    expect(user.content).toContain('Old follow-up');
  });

  it('can test a counter-claim with a search, then return a critique', async () => {
    const llm = scriptedLlm([
      useTools({ tool: 'webSearch', input: { query: 'evidence against claim one' } }),
      final({
        gaps: ['Missing long-term data'],
        followUpTasks: [{ agent: 'researcher', goal: 'Find long-term data' }],
      }),
    ]);
    const agent = new Critic({ llm, tools: fakeTools({ search: [source(5)] }) });
    const { context } = seed();

    const result = await agent.run(task, context);

    expect(llm.calls[1].at(-1).content).toContain('Title 5');
    expect(result.critique.gaps).toEqual(['Missing long-term data']);
    expect(result.critique.followUps).toEqual([
      { agent: 'researcher', goal: 'Find long-term data', claimIds: [] },
    ]);
    expect(result.findings).toBe('Critic found 1 issue(s) and asked for 1 follow-up task(s).');
    expect(result.claims).toEqual([]);
  });
});
