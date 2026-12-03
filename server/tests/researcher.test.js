import { describe, expect, it } from 'vitest';
import { Researcher } from '../src/services/agents/researcher.js';
import {
  fakeTools,
  final,
  makeContext,
  scriptedLlm,
  source,
  useTools,
} from './helpers/agentKit.js';

const task = { id: 't1', agent: 'researcher', goal: 'Find the effect of sleep', dependsOn: ['t0'] };

describe('Researcher', () => {
  it('builds claims from real sources and drops labels no tool returned', async () => {
    const llm = scriptedLlm([
      useTools({ tool: 'webSearch', input: { query: 'sleep' } }),
      final({
        findings: 'Sleep helps memory.',
        claims: [
          { text: 'Sleep helps memory.', sourceIds: ['[s1]', 's9'] },
          { text: 'An unsourced claim.', sourceIds: [] },
        ],
        notes: ['Few recent studies.'],
      }),
    ]);
    const agent = new Researcher({ llm, tools: fakeTools({ search: [source(1)] }) });
    const { context, published } = makeContext();

    const result = await agent.run(task, context);

    expect(result.claims.map((c) => [c.id, c.sourceIds, c.status])).toEqual([
      ['c1', ['s1'], 'uncertain'],
      ['c2', [], 'uncertain'],
    ]);
    expect(result.notes).toEqual([
      'Few recent studies.',
      'Ignored 1 source label(s) that no tool returned.',
    ]);
    expect(published.filter((e) => e.type === 'claim:added')).toHaveLength(2);
  });

  it('keeps at most six claims', async () => {
    const claims = Array.from({ length: 9 }, (_, i) => ({
      text: `Fact number ${i}`,
      sourceIds: [],
    }));
    const llm = scriptedLlm([final({ findings: 'Many.', claims })]);
    const agent = new Researcher({ llm, tools: fakeTools() });
    // No tool turn needed: the model may answer straight away.
    const result = await agent.run(task, makeContext().context);
    expect(result.claims).toHaveLength(6);
  });

  it('shows earlier findings and uploaded documents in the prompt', async () => {
    const llm = scriptedLlm([final({ findings: 'Ok.' })]);
    const agent = new Researcher({ llm, tools: fakeTools() });
    const { context } = makeContext({ documents: [{ id: 'd1', name: 'paper.pdf' }] });
    context.setOutput('t0', { findings: 'Earlier result.' }, 'researcher');

    await agent.run(task, context);

    const user = llm.calls[0][1].content;
    expect(user).toContain('Main question: Does sleep affect memory?');
    expect(user).toContain('Your task (t1): Find the effect of sleep');
    expect(user).toContain('- (t0) Earlier result.');
    expect(user).toContain('paper.pdf (id d1)');
  });
});
