import { describe, expect, it, vi } from 'vitest';
import { createAgents } from '../src/services/agents/index.js';
import { fakeTools, final, source, useTools } from './helpers/agentKit.js';
import { defaultPlan, RESEARCH_ID, setup } from './helpers/orchestratorKit.js';

// A model that answers by reading the prompt, so parallel tasks cannot mix up their replies.
const routedLlm = () => ({
  chatJson: vi.fn(async ({ messages, schema }) => {
    const system = messages[0].content;
    const user = messages[1].content;
    const observed = messages.some((m) => m.role === 'user' && m.content.startsWith('###'));
    let reply;

    if (system.includes('You are the Planner')) {
      reply = defaultPlan;
    } else if (system.includes('You are a Researcher')) {
      const isA = user.includes('Find A');
      reply = observed
        ? final({
            findings: isA ? 'A found.' : 'B found.',
            claims: [{ text: isA ? 'Fact A.' : 'Fact B.', sourceIds: [isA ? 's1' : 's2'] }],
          })
        : useTools({ tool: 'webSearch', input: { query: isA ? 'a' : 'b' } });
    } else if (system.includes('You are an Analyst')) {
      reply = final({
        findings: 'Compared.',
        claims: [{ text: 'A and B agree.', sourceIds: ['s1', 's2'] }],
      });
    } else if (system.includes('You are the Critic')) {
      reply = final({ gaps: [], conflicts: [], weakClaims: [], followUpTasks: [] });
    } else if (system.includes('You are a Fact Checker')) {
      const ids = [...user.matchAll(/\[(c\d+)\]/g)].map((m) => m[1]);
      reply = observed
        ? final({
            checks: ids.map((claimId) => ({ claimId, verdict: 'supported', supportIds: ['s2'] })),
          })
        : useTools({ tool: 'webSearch', input: { query: 'verify' } });
    } else {
      reply = {
        title: 'A and B',
        answer: 'Fact A holds [s1][s2]. Fact B has one source [s2][s9].',
        keyTakeaways: ['A is solid.'],
        limitations: ['B has one source.'],
      };
    }
    return schema.parse(reply);
  }),
});

describe('orchestrator with the real agents', () => {
  it('runs a whole research from question to cited report', async () => {
    const tools = fakeTools({ search: [source(1), source(2)] });
    const agents = createAgents({ llm: routedLlm(), tools });
    const { run, repo, bus } = setup({ agents });

    await run();

    const research = repo.state.research;
    expect(research.status).toBe('done');

    const report = research.finalReport;
    expect(report.title).toBe('A and B');
    // Labels come from code: A and the analyst claim have two sites, B has only one.
    expect(report.sections.verified.map((c) => c.text)).toEqual(['Fact A.', 'A and B agree.']);
    expect(report.sections.uncertain.map((c) => c.text)).toEqual(['Fact B.']);
    // The invented [s9] was removed.
    expect(report.answer).toBe('Fact A holds [s1][s2]. Fact B has one source [s2].');
    expect(report.sources.map((s) => s.id).sort()).toEqual(['s1', 's2']);

    // Everything was saved.
    expect(repo.state.snapshot.claims.map((c) => [c.id, c.status])).toEqual([
      ['c1', 'verified'],
      ['c2', 'uncertain'],
      ['c3', 'verified'],
    ]);
    expect([...repo.state.tasks.values()].every((t) => t.status === 'done')).toBe(true);

    const researcherRun = repo.state.agentRuns.find((r) => r.taskKey === 't1');
    expect(researcherRun.toolCalls).toEqual([
      expect.objectContaining({ tool: 'webSearch', ok: true }),
    ]);
    expect(researcherRun.usage.toolCalls).toBe(1);

    // The live stream carries enough to draw the run.
    const events = bus.replay(RESEARCH_ID);
    expect(events[0].type).toBe('plan:created');
    expect(events.at(-1).type).toBe('report:ready');
    const tool = events.find((e) => e.type === 'tool:called' && e.payload.taskId === 'verify');
    expect(tool.agent).toBe('factChecker');
    expect(events.find((e) => e.type === 'factcheck:result').payload).toMatchObject({
      checked: 3,
      verified: 2,
      uncertain: 1,
    });
  });

  it('survives a search outage in one task', async () => {
    const tools = fakeTools({ search: [source(1), source(2)] });
    // The search for task t1 (query "a") fails, as if the provider were down.
    const flaky = {
      describe: tools.describe,
      run: async (name, input, ctx) =>
        input.query === 'a' ? { ok: false, error: 'search is down' } : tools.run(name, input, ctx),
    };
    const { run, repo } = setup({ agents: createAgents({ llm: routedLlm(), tools: flaky }) });

    await run();

    // t1's model saw the error and still answered, so the run finishes.
    expect(repo.state.research.status).toBe('done');
    expect(repo.state.snapshot.claims.length).toBeGreaterThan(0);
  });
});
