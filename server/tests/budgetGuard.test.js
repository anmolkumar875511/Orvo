import { describe, expect, it } from 'vitest';
import { BudgetExceededError, createBudget } from '../src/services/llm/budgetGuard.js';

describe('BudgetGuard', () => {
  it('stops LLM calls at the limit', () => {
    const budget = createBudget({ maxLlmCalls: 2 });
    budget.chargeLlmCall();
    budget.chargeLlmCall();
    expect(() => budget.chargeLlmCall()).toThrow(BudgetExceededError);
  });

  it('stops tool calls at the limit', () => {
    const budget = createBudget({ maxToolCalls: 1 });
    budget.chargeToolCall();
    expect(() => budget.chargeToolCall()).toThrow(BudgetExceededError);
  });

  it('stops new calls once tokens are used up', () => {
    const budget = createBudget({ maxTokens: 100 });
    budget.chargeLlmCall();
    budget.addTokens(120);
    expect(() => budget.chargeLlmCall()).toThrow(/tokens/);
  });

  it('tells optional work whether it can run', () => {
    const budget = createBudget({ maxLlmCalls: 3 });
    expect(budget.canAfford({ llmCalls: 2 })).toBe(true);
    budget.chargeLlmCall();
    budget.chargeLlmCall();
    expect(budget.canAfford({ llmCalls: 2 })).toBe(false);
    expect(budget.exhausted).toBe(false);
    budget.chargeLlmCall();
    expect(budget.exhausted).toBe(true);
  });

  it('times out a slow agent', async () => {
    const budget = createBudget({ agentTimeoutMs: 20 });
    await expect(budget.runAgent('researcher', () => new Promise(() => {}))).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
  });

  it('lets a fast agent finish', async () => {
    const budget = createBudget({ agentTimeoutMs: 100 });
    await expect(budget.runAgent('researcher', async () => 'done')).resolves.toBe('done');
  });

  it('reports usage', () => {
    const budget = createBudget({ maxLlmCalls: 5 });
    budget.chargeLlmCall();
    budget.addTokens(50);
    expect(budget.snapshot().used).toEqual({ llmCalls: 1, toolCalls: 0, tokens: 50 });
  });
});
