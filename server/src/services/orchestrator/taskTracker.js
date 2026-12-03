// Wraps the run budget and context for one task, so we can record what that task used
// (model calls, tool calls, tokens) even when several tasks run at the same time.
export const trackTask = ({ context, budget, taskKey }) => {
  const usage = { llmCalls: 0, toolCalls: 0, tokens: 0 };
  const toolCalls = [];

  const trackedBudget = {
    chargeLlmCall() {
      budget.chargeLlmCall();
      usage.llmCalls += 1;
    },
    chargeToolCall() {
      budget.chargeToolCall();
      usage.toolCalls += 1;
    },
    addTokens(count = 0) {
      budget.addTokens(count);
      usage.tokens += count;
    },
    canAfford: (needs) => budget.canAfford(needs),
    get exhausted() {
      return budget.exhausted;
    },
    runAgent: (label, task) => budget.runAgent(label, task),
    snapshot: () => budget.snapshot(),
  };

  // Events from this task carry its id, so the UI can attach them to the right node.
  const emit = (type, payload, agent) => {
    if (type === 'tool:called') {
      toolCalls.push({ tool: payload.tool, input: payload.input, ok: null });
    } else if (type === 'tool:result') {
      const open = toolCalls.find((c) => c.tool === payload.tool && c.ok === null);
      if (open)
        Object.assign(open, { ok: payload.ok, summary: payload.summary, error: payload.error });
    }
    return context.emit(type, { taskId: taskKey, ...payload }, agent);
  };

  const registerSource = (source) => {
    const id = context.registerSource(source);
    context.tagSource(id, taskKey);
    return id;
  };

  return {
    context: { ...context, budget: trackedBudget, emit, registerSource },
    usage,
    toolCalls,
  };
};
