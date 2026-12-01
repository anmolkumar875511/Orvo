import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { withTimeout } from '../../utils/withTimeout.js';

export class BudgetExceededError extends AppError {
  constructor(kind, limit) {
    super(`Run budget reached: ${kind} limit is ${limit}`, 429, {
      code: 'BUDGET_EXCEEDED',
      details: { kind, limit },
    });
    this.name = 'BudgetExceededError';
  }
}

const defaultLimits = () => ({
  maxLlmCalls: env.MAX_LLM_CALLS_PER_RUN,
  maxToolCalls: env.MAX_TOOL_CALLS_PER_RUN,
  maxTokens: env.MAX_TOKENS_PER_RUN,
  agentTimeoutMs: env.AGENT_TIMEOUT_MS,
});

export class BudgetGuard {
  #limits;
  #used = { llmCalls: 0, toolCalls: 0, tokens: 0 };

  constructor(limits = {}) {
    this.#limits = { ...defaultLimits(), ...limits };
  }

  chargeLlmCall() {
    if (this.#used.llmCalls >= this.#limits.maxLlmCalls) {
      throw new BudgetExceededError('llmCalls', this.#limits.maxLlmCalls);
    }
    if (this.#used.tokens >= this.#limits.maxTokens) {
      throw new BudgetExceededError('tokens', this.#limits.maxTokens);
    }
    this.#used.llmCalls += 1;
  }

  chargeToolCall() {
    if (this.#used.toolCalls >= this.#limits.maxToolCalls) {
      throw new BudgetExceededError('toolCalls', this.#limits.maxToolCalls);
    }
    this.#used.toolCalls += 1;
  }

  addTokens(count = 0) {
    this.#used.tokens += count;
  }

  // Optional work (extra critic round, extra checks) runs only while there is room.
  canAfford({ llmCalls = 1, toolCalls = 0 } = {}) {
    return (
      this.#used.llmCalls + llmCalls <= this.#limits.maxLlmCalls &&
      this.#used.toolCalls + toolCalls <= this.#limits.maxToolCalls &&
      this.#used.tokens < this.#limits.maxTokens
    );
  }

  get exhausted() {
    return !this.canAfford({ llmCalls: 1 });
  }

  runAgent(label, task) {
    return withTimeout(Promise.resolve().then(task), this.#limits.agentTimeoutMs, label);
  }

  snapshot() {
    return { used: { ...this.#used }, limits: { ...this.#limits } };
  }
}

export const createBudget = (limits) => new BudgetGuard(limits);
