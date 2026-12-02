import { z } from 'zod';
import { AGENT_LIMITS } from '../../config/constants.js';
import { FORCE_FINAL, today, toolProtocol } from '../../prompts/shared.js';
import { BudgetExceededError } from '../llm/budgetGuard.js';
import { clip, formatToolOutput } from './format.js';

const toolsTurn = z.object({
  action: z.literal('tools'),
  calls: z
    .array(
      z.object({
        tool: z.string(),
        input: z.record(z.string(), z.unknown()).default({}),
      }),
    )
    .min(1)
    .max(AGENT_LIMITS.MAX_CALLS_PER_TURN),
});

const finalTurn = (outputSchema) => z.object({ action: z.literal('final'), output: outputSchema });

const unique = (list) => [...new Set(list)];

// Agents are stateless and shared between concurrent tasks. Everything a run needs
// arrives through run(task, context).
//
// Subclasses provide:
//   outputSchema        Zod schema of the model's final output
//   buildPrompt()       { system, user, meta? }
//   finish()            turns validated output into { findings, claims, sources, notes }
//   shortCircuit()      optional: return a result to skip the model
export class BaseAgent {
  constructor({ role, llm, tools, clock = () => new Date() }) {
    this.role = role;
    this.llm = llm;
    this.tools = tools;
    this.clock = clock;
  }

  get toolRounds() {
    return AGENT_LIMITS.TOOL_ROUNDS[this.role] ?? 0;
  }

  run(task, context) {
    const work = () => this.#execute(task, context);
    return context.budget ? context.budget.runAgent(this.role, work) : work();
  }

  async #execute(task, context) {
    const early = this.shortCircuit?.(task, context);
    if (early) return early;

    const { system, user, meta } = this.buildPrompt(task, context);
    const toolDefs = this.toolRounds > 0 ? this.tools.describe(this.role) : [];
    const useTools = toolDefs.length > 0;

    const messages = [
      {
        role: 'system',
        content: [system, today(this.clock()), useTools ? toolProtocol(toolDefs) : '']
          .filter(Boolean)
          .join('\n\n'),
      },
      { role: 'user', content: user },
    ];

    const output = useTools
      ? await this.#toolLoop(messages, context)
      : await this.llm.chatJson({
          role: this.role,
          messages,
          schema: this.outputSchema,
          budget: context.budget,
        });

    return this.finish(output, task, context, meta);
  }

  // think -> call tools -> observe -> ... -> final answer
  async #toolLoop(messages, context) {
    const anyTurn = z.discriminatedUnion('action', [toolsTurn, finalTurn(this.outputSchema)]);
    const finalOnly = finalTurn(this.outputSchema);
    const seen = new Set();
    let closed = false;

    for (let round = 0; ; round += 1) {
      const forced = closed || round >= this.toolRounds;
      if (forced) messages.push({ role: 'user', content: FORCE_FINAL });

      const turn = await this.llm.chatJson({
        role: this.role,
        messages,
        schema: forced ? finalOnly : anyTurn,
        budget: context.budget,
      });
      if (turn.action === 'final') return turn.output;

      messages.push({ role: 'assistant', content: JSON.stringify(turn) });
      const { text, budgetStop } = await this.#runCalls(turn.calls, seen, context);
      messages.push({ role: 'user', content: clip(text) });
      closed = budgetStop;
    }
  }

  async #runCalls(calls, seen, context) {
    const toolContext = {
      agent: this.role,
      budget: context.budget,
      emit: (type, payload) => context.emit(type, payload, this.role),
    };

    const entries = await Promise.all(
      calls.map(async (call) => {
        const key = `${call.tool}:${JSON.stringify(call.input)}`;
        if (seen.has(key)) return { call, repeat: true };
        seen.add(key);
        try {
          return { call, result: await this.tools.run(call.tool, call.input, toolContext) };
        } catch (err) {
          if (err instanceof BudgetExceededError) return { call, stop: err.message };
          throw err;
        }
      }),
    );

    // Format in order, so source labels are stable.
    const text = entries
      .map(({ call, result, repeat, stop }) => {
        const head = `### ${call.tool} ${JSON.stringify(call.input)}`;
        if (repeat) return `${head}\nYou already made this call. Use the earlier result.`;
        if (stop) return `${head}\nNot run: ${stop}`;
        if (!result.ok) return `${head}\nERROR: ${result.error}`;
        return `${head}\n${formatToolOutput(result.output, context)}`;
      })
      .join('\n\n');

    return { text, budgetStop: entries.some((e) => e.stop) };
  }

  // Saves claims in the run context. Source labels the model made up are dropped, so a
  // claim never cites a source that no tool returned.
  recordClaims(drafts, task, context) {
    const claims = [];
    const used = [];
    let dropped = 0;

    for (const draft of drafts.slice(0, AGENT_LIMITS.MAX_CLAIMS_PER_TASK)) {
      const valid = draft.sourceIds.filter((id) => context.hasSource(id));
      dropped += draft.sourceIds.length - valid.length;
      const claim = context.addClaim({
        text: draft.text,
        sourceIds: valid,
        taskId: task.id,
        agent: this.role,
      });
      claims.push(claim);
      used.push(...claim.sourceIds);
    }

    const notes = dropped ? [`Ignored ${dropped} source label(s) that no tool returned.`] : [];
    return { claims, sourceIds: unique(used), notes };
  }
}
