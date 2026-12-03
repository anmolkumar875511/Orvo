import { describe, expect, it } from 'vitest';
import { createAgents } from '../src/services/agents/index.js';
import { createBudget } from '../src/services/llm/budgetGuard.js';
import {
  fakeTools,
  final,
  makeContext,
  scriptedLlm,
  source,
  useTools,
} from './helpers/agentKit.js';

// Runs the five agents in the order the Phase 4 orchestrator will, sharing one run context.
describe('agents pipeline', () => {
  it('plan -> research -> analyse -> fact check -> summarize', async () => {
    const llm = scriptedLlm([
      // planner
      {
        tasks: [
          { id: 't1', agent: 'researcher', goal: 'Find evidence A', dependsOn: [] },
          { id: 't2', agent: 'researcher', goal: 'Find evidence B', dependsOn: [] },
          { id: 't3', agent: 'analyst', goal: 'Compare A and B', dependsOn: ['t1', 't2'] },
        ],
      },
      // t1: web search
      useTools({ tool: 'webSearch', input: { query: 'a' } }),
      final({ findings: 'A found.', claims: [{ text: 'Fact A.', sourceIds: ['s1'] }] }),
      // t2: wikipedia
      useTools({ tool: 'wikipedia', input: { query: 'b' } }),
      final({ findings: 'B found.', claims: [{ text: 'Fact B.', sourceIds: ['s3'] }] }),
      // t3: analyst
      useTools({ tool: 'calculator', input: { expression: '1 + 1' } }),
      final({
        findings: 'Compared.',
        claims: [{ text: 'A and B add up.', sourceIds: ['s1', 's3', 's8'] }],
      }),
      // fact checker
      useTools({ tool: 'webSearch', input: { query: 'verify' } }),
      final({
        checks: [{ claimId: 'c1', verdict: 'supported', supportIds: ['s2'], contradictIds: [] }],
      }),
      // summarizer
      {
        title: 'A and B',
        answer: 'Fact A holds [s1][s2]. B is less certain [s3][s8].',
        keyTakeaways: ['A is solid.'],
        limitations: ['Only one source for B.'],
      },
    ]);
    const tools = fakeTools({ search: [source(1), source(2)], wiki: [source(3)] });
    const agents = createAgents({ llm, tools });

    const budget = createBudget({ maxLlmCalls: 20, maxToolCalls: 10 });
    const { context, published } = makeContext({ budget });

    const { plan } = await agents.planner.run({ id: 'plan', goal: context.query }, context);
    for (const task of plan.tasks) {
      const result = await agents[task.agent].run(task, context);
      context.setOutput(task.id, result, task.agent);
    }
    await agents.factChecker.run({ id: 'verify', dependsOn: [] }, context);
    const { report } = await agents.summarizer.run({ id: 'report', dependsOn: [] }, context);

    // Only claims the fact checker confirmed with two independent sites are verified.
    expect(report.sections.verified.map((c) => c.text)).toEqual(['Fact A.']);
    expect(report.sections.uncertain.map((c) => c.text)).toEqual(['Fact B.', 'A and B add up.']);
    expect(report.sections.conflicting).toEqual([]);

    // The made-up s8 never reaches the claims or the answer.
    expect(context.getClaim('c3').sourceIds).toEqual(['s1', 's3']);
    expect(report.answer).toBe('Fact A holds [s1][s2]. B is less certain [s3].');
    expect(report.sources.map((s) => s.id).sort()).toEqual(['s1', 's2', 's3']);

    expect(published.map((e) => e.type)).toEqual([
      'tool:called',
      'tool:result',
      'claim:added',
      'tool:called',
      'tool:result',
      'claim:added',
      'tool:called',
      'tool:result',
      'claim:added',
      'tool:called',
      'tool:result',
      'factcheck:result',
    ]);

    // 10 model calls: planner 1, three tool agents x 2, fact checker 2, summarizer 1. 4 tool calls.
    expect(budget.snapshot().used.toolCalls).toBe(4);
    expect(llm.chatJson).toHaveBeenCalledTimes(10);
  });
});
