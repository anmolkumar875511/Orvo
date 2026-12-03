import { describe, expect, it } from 'vitest';
import { Analyst } from '../src/services/agents/analyst.js';
import {
  fakeTools,
  final,
  makeContext,
  scriptedLlm,
  source,
  useTools,
} from './helpers/agentKit.js';

describe('Analyst', () => {
  const task = {
    id: 't3',
    agent: 'analyst',
    goal: 'Compare the two results',
    dependsOn: ['t1', 't2'],
  };

  const seed = () => {
    const { context, published } = makeContext();
    const s1 = context.registerSource(source(1));
    const s2 = context.registerSource(source(2));
    const a = context.addClaim({ text: 'Group A grew 10%.', sourceIds: [s1], taskId: 't1' });
    const b = context.addClaim({ text: 'Group B grew 30%.', sourceIds: [s2], taskId: 't2' });
    context.setOutput('t1', { findings: 'A result.', claims: [a] }, 'researcher');
    context.setOutput('t2', { findings: 'B result.', claims: [b] }, 'researcher');
    return { context, published };
  };

  it('uses only the calculator and reads claims from its dependencies', async () => {
    const llm = scriptedLlm([
      useTools({ tool: 'calculator', input: { expression: '30 - 10' } }),
      final({
        findings: 'B grew faster.',
        claims: [{ text: 'B grew 20 points more than A.', sourceIds: ['s1', 's2'] }],
        notes: ['Computed 30 - 10 = 20.'],
      }),
    ]);
    const agent = new Analyst({ llm, tools: fakeTools() });
    const { context } = seed();

    const result = await agent.run(task, context);

    const [system, user] = llm.calls[0];
    expect(system.content).toContain('"name":"calculator"');
    expect(system.content).not.toContain('"name":"webSearch"');
    expect(user.content).toContain('[c1] Group A grew 10%.');
    expect(user.content).toContain('[c2] Group B grew 30%.');
    expect(llm.calls[1].at(-1).content).toContain('30 - 10 = 42');
    expect(result.claims[0]).toMatchObject({ id: 'c3', sourceIds: ['s1', 's2'] });
  });

  it('is not allowed to cite sources it was never shown', async () => {
    const llm = scriptedLlm([
      final({ findings: 'Made up.', claims: [{ text: 'Invented fact.', sourceIds: ['s7'] }] }),
    ]);
    const agent = new Analyst({ llm, tools: fakeTools() });
    const result = await agent.run(task, seed().context);

    expect(result.claims[0].sourceIds).toEqual([]);
    expect(result.notes.join(' ')).toMatch(/Ignored 1 source label/);
  });
});
