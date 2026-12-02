import { z } from 'zod';
import { TOOL_ACCESS } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { withTimeout } from '../../utils/withTimeout.js';
import { BudgetExceededError } from '../llm/budgetGuard.js';

export const defineTool = ({ name, description, schema, execute, summarize }) => {
  if (!name || !description || !schema || typeof execute !== 'function') {
    throw new AppError('Tool needs a name, description, schema and execute()', 500, {
      code: 'CONFIG_ERROR',
    });
  }
  return Object.freeze({ name, description, schema, execute, summarize });
};

const issuesToText = (error) =>
  error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');

// ctx: { agent, budget, emit(type, payload) }. Tool failures come back as { ok: false }
// so an agent can react. Budget errors are thrown so the run can stop or skip optional work.
export const createToolRegistry = (tools = []) => {
  const map = new Map();

  const register = (tool) => {
    if (map.has(tool.name)) {
      throw new AppError(`Tool already registered: ${tool.name}`, 500, { code: 'CONFIG_ERROR' });
    }
    map.set(tool.name, tool);
  };
  tools.forEach(register);

  const allowedFor = (agent) => TOOL_ACCESS[agent] ?? [];

  const describe = (agent) =>
    allowedFor(agent)
      .filter((name) => map.has(name))
      .map((name) => {
        const { description, schema } = map.get(name);
        const { $schema: _omit, ...parameters } = z.toJSONSchema(schema);
        return { name, description, parameters };
      });

  const run = async (name, input, ctx = {}) => {
    const fail = (error) => ({ ok: false, error });
    const tool = map.get(name);

    if (!tool) return fail(`Unknown tool: ${name}`);
    if (ctx.agent && !allowedFor(ctx.agent).includes(name)) {
      return fail(`Agent "${ctx.agent}" cannot use tool "${name}"`);
    }

    const parsed = tool.schema.safeParse(input);
    if (!parsed.success) return fail(`Invalid input: ${issuesToText(parsed.error)}`);

    ctx.budget?.chargeToolCall();
    ctx.emit?.('tool:called', { tool: name, input: parsed.data });

    try {
      const output = await withTimeout(
        Promise.resolve().then(() => tool.execute(parsed.data)),
        env.TOOL_TIMEOUT_MS,
        `Tool ${name}`,
      );
      ctx.emit?.('tool:result', { tool: name, ok: true, summary: tool.summarize?.(output) });
      return { ok: true, output };
    } catch (err) {
      if (err instanceof BudgetExceededError) throw err;
      ctx.emit?.('tool:result', { tool: name, ok: false, error: err.message });
      return fail(err.message);
    }
  };

  return { register, has: (name) => map.has(name), names: () => [...map.keys()], describe, run };
};
