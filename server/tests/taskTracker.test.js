import { describe, expect, it } from 'vitest';
import { createBudget } from '../src/services/llm/budgetGuard.js';
import { trackTask } from '../src/services/orchestrator/taskTracker.js';
import { makeContext } from './helpers/agentKit.js';

describe('trackTask', () => {
  it('counts one task’s usage while charging the shared budget', () => {
    const budget = createBudget({ maxLlmCalls: 10, maxToolCalls: 10 });
    const { context } = makeContext({ budget });
    const a = trackTask({ context, budget, taskKey: 't1' });
    const b = trackTask({ context, budget, taskKey: 't2' });

    a.context.budget.chargeLlmCall();
    a.context.budget.addTokens(40);
    b.context.budget.chargeLlmCall();
    b.context.budget.chargeToolCall();

    expect(a.usage).toEqual({ llmCalls: 1, toolCalls: 0, tokens: 40 });
    expect(b.usage).toEqual({ llmCalls: 1, toolCalls: 1, tokens: 0 });
    expect(budget.snapshot().used).toEqual({ llmCalls: 2, toolCalls: 1, tokens: 40 });
  });

  it('still enforces the shared limits', () => {
    const budget = createBudget({ maxLlmCalls: 1 });
    const { context } = makeContext({ budget });
    const { context: tracked } = trackTask({ context, budget, taskKey: 't1' });

    tracked.budget.chargeLlmCall();
    expect(() => tracked.budget.chargeLlmCall()).toThrow(/budget/);
    expect(tracked.budget.canAfford()).toBe(false);
    expect(tracked.budget.exhausted).toBe(true);
  });

  it('adds the task id to events and records tool calls in order', () => {
    const budget = createBudget();
    const { context, published } = makeContext({ budget });
    const tracker = trackTask({ context, budget, taskKey: 't7' });

    tracker.context.emit('tool:called', { tool: 'webSearch', input: { query: 'a' } }, 'researcher');
    tracker.context.emit('tool:called', { tool: 'webSearch', input: { query: 'b' } }, 'researcher');
    tracker.context.emit(
      'tool:result',
      { tool: 'webSearch', ok: true, summary: '3 results' },
      'researcher',
    );
    tracker.context.emit(
      'tool:result',
      { tool: 'webSearch', ok: false, error: 'down' },
      'researcher',
    );

    expect(tracker.toolCalls).toEqual([
      {
        tool: 'webSearch',
        input: { query: 'a' },
        ok: true,
        summary: '3 results',
        error: undefined,
      },
      { tool: 'webSearch', input: { query: 'b' }, ok: false, summary: undefined, error: 'down' },
    ]);
    expect(published[0]).toMatchObject({
      type: 'tool:called',
      agent: 'researcher',
      payload: { taskId: 't7', tool: 'webSearch' },
    });
  });

  it('leaves the shared context untouched', () => {
    const budget = createBudget();
    const { context } = makeContext({ budget });
    trackTask({ context, budget, taskKey: 't1' });
    expect(context.budget).toBe(budget);
  });
});
