import { describe, expect, it, vi } from 'vitest';
import { AGENTS } from '../src/config/constants.js';
import { createBudget } from '../src/services/llm/budgetGuard.js';
import { Researcher } from '../src/services/agents/researcher.js';
import {
  fakeTools,
  final,
  makeContext,
  scriptedLlm,
  source,
  useTools,
} from './helpers/agentKit.js';

const task = { id: 't1', agent: 'researcher', goal: 'Find the effect of sleep', dependsOn: [] };
const answer = (claims = []) => final({ findings: 'Done.', claims, notes: [] });

const build = (replies, toolData = {}) => {
  const llm = scriptedLlm(replies);
  const tools = fakeTools(toolData);
  const agent = new Researcher({ llm, tools, clock: () => new Date('2026-11-25T10:00:00Z') });
  return { llm, tools, agent };
};

describe('tool loop', () => {
  it('searches, shows labeled results, then returns the final answer', async () => {
    const { llm, agent } = build(
      [
        useTools({ tool: 'webSearch', input: { query: 'sleep memory' } }),
        answer([{ text: 'Sleep helps memory.', sourceIds: ['s1'] }]),
      ],
      { search: [source(1)] },
    );
    const { context } = makeContext();

    const result = await agent.run(task, context);

    expect(llm.chatJson).toHaveBeenCalledTimes(2);
    const secondCall = llm.calls[1];
    expect(secondCall.at(-2)).toMatchObject({ role: 'assistant' });
    expect(secondCall.at(-1).content).toContain('### webSearch {"query":"sleep memory"}');
    expect(secondCall.at(-1).content).toContain('[s1] Title 1');
    expect(result.claims[0]).toMatchObject({ id: 'c1', sourceIds: ['s1'] });
    expect(result.sources).toEqual(['s1']);
  });

  it('puts the date, role rules and only this agent’s tools in the system prompt', async () => {
    const { llm, agent } = build([answer()]);
    await agent.run(task, makeContext().context);

    const system = llm.calls[0][0].content;
    expect(system).toContain("Today's date: 2026-11-25.");
    expect(system).toContain('You are a Researcher');
    expect(system).toContain('"name":"webSearch"');
    expect(system).toContain('"name":"docRetrieval"');
    expect(system).not.toContain('"name":"calculator"');
  });

  it('runs parallel calls in one turn with stable labels', async () => {
    const { llm, agent } = build(
      [
        useTools(
          { tool: 'webSearch', input: { query: 'a' } },
          { tool: 'wikipedia', input: { query: 'b' } },
        ),
        answer(),
      ],
      { search: [source(1)], wiki: [source(2)] },
    );
    await agent.run(task, makeContext().context);

    const observation = llm.calls[1].at(-1).content;
    expect(observation.indexOf('[s1] Title 1')).toBeLessThan(observation.indexOf('[s2] Title 2'));
  });

  it('shows tool errors to the model instead of failing the run', async () => {
    const { llm, agent } = build([
      useTools({ tool: 'webSearch', input: {} }),
      useTools({ tool: 'ghost', input: {} }),
      answer(),
    ]);
    await agent.run(task, makeContext().context);

    expect(llm.calls[1].at(-1).content).toMatch(/ERROR: Invalid input: query/);
    expect(llm.calls[2].at(-2).content).toMatch(/ERROR: Unknown tool: ghost/);
  });

  it('does not run an identical call twice or charge for it', async () => {
    const { llm, agent } = build(
      [
        useTools({ tool: 'webSearch', input: { query: 'same' } }),
        useTools({ tool: 'webSearch', input: { query: 'same' } }),
        answer(),
      ],
      { search: [source(1)] },
    );
    const budget = createBudget();
    await agent.run(task, makeContext({ budget }).context);

    expect(llm.calls[2].at(-2).content).toContain('You already made this call');
    expect(budget.snapshot().used.toolCalls).toBe(1);
  });

  it('forces a final answer after the allowed tool rounds', async () => {
    const { llm, agent } = build(
      [
        useTools({ tool: 'webSearch', input: { query: 'one' } }),
        useTools({ tool: 'webSearch', input: { query: 'two' } }),
        answer(),
      ],
      { search: [source(1)] },
    );
    await agent.run(task, makeContext().context);

    expect(llm.chatJson).toHaveBeenCalledTimes(3);
    expect(llm.calls[2].at(-1).content).toMatch(/Tool use is closed/);
    // The forced turn only accepts a final answer.
    const { schema } = llm.chatJson.mock.calls[2][0];
    expect(schema.safeParse(useTools({ tool: 'webSearch', input: {} })).success).toBe(false);
  });

  it('closes tools and asks for a final answer when the tool budget is spent', async () => {
    const { llm, agent } = build(
      [useTools({ tool: 'webSearch', input: { query: 'one' } }), answer()],
      { search: [source(1)] },
    );
    const budget = createBudget({ maxToolCalls: 0 });
    const result = await agent.run(task, makeContext({ budget }).context);

    expect(llm.calls[1].at(-2).content).toContain('Not run: Run budget reached');
    expect(llm.calls[1].at(-1).content).toMatch(/Tool use is closed/);
    expect(result.findings).toBe('Done.');
  });

  it('stops the run when the LLM budget is spent', async () => {
    const llm = { chatJson: vi.fn(async ({ budget }) => budget.chargeLlmCall()) };
    const agent = new Researcher({ llm, tools: fakeTools() });
    const budget = createBudget({ maxLlmCalls: 0 });
    await expect(agent.run(task, makeContext({ budget }).context)).rejects.toMatchObject({
      code: 'BUDGET_EXCEEDED',
    });
  });

  it('enforces the agent timeout', async () => {
    const llm = { chatJson: vi.fn(() => new Promise(() => {})) };
    const agent = new Researcher({ llm, tools: fakeTools() });
    const budget = createBudget({ agentTimeoutMs: 20 });
    await expect(agent.run(task, makeContext({ budget }).context)).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
  });

  it('emits tool events tagged with the agent', async () => {
    const { agent } = build([useTools({ tool: 'webSearch', input: { query: 'x' } }), answer()], {
      search: [source(1)],
    });
    const { context, published } = makeContext();
    await agent.run(task, context);

    expect(published.map((e) => e.type)).toEqual(['tool:called', 'tool:result']);
    expect(published.every((e) => e.agent === AGENTS.RESEARCHER)).toBe(true);
  });

  it('retries nothing itself: bad model output is the LLM client’s job', async () => {
    const { agent } = build([{ action: 'final', output: { findings: '' } }]);
    await expect(agent.run(task, makeContext().context)).rejects.toThrow();
  });
});
