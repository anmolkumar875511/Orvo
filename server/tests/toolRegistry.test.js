import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AGENTS } from '../src/config/constants.js';
import { createBudget } from '../src/services/llm/budgetGuard.js';
import { createToolRegistry, defineTool } from '../src/services/tools/registry.js';

const makeTool = (overrides = {}) =>
  defineTool({
    name: 'calculator',
    description: 'test tool',
    schema: z.object({ n: z.number() }),
    execute: async ({ n }) => ({ doubled: n * 2 }),
    summarize: (out) => `got ${out.doubled}`,
    ...overrides,
  });

describe('defineTool', () => {
  it('requires the full shape', () => {
    expect(() => defineTool({ name: 'x' })).toThrow(/needs a name/);
  });
});

describe('registry.run', () => {
  it('runs a tool and returns its output', async () => {
    const registry = createToolRegistry([makeTool()]);
    await expect(registry.run('calculator', { n: 2 })).resolves.toEqual({
      ok: true,
      output: { doubled: 4 },
    });
  });

  it('fails softly for unknown tools and bad input', async () => {
    const registry = createToolRegistry([makeTool()]);
    expect(await registry.run('ghost', {})).toMatchObject({ ok: false, error: /Unknown tool/ });
    expect(await registry.run('calculator', { n: 'x' })).toMatchObject({
      ok: false,
      error: /Invalid input: n/,
    });
  });

  it('only lets an agent use its own tools', async () => {
    const registry = createToolRegistry([makeTool()]);
    const denied = await registry.run('calculator', { n: 1 }, { agent: AGENTS.RESEARCHER });
    expect(denied).toMatchObject({ ok: false, error: /cannot use tool/ });
    expect(await registry.run('calculator', { n: 1 }, { agent: AGENTS.ANALYST })).toMatchObject({
      ok: true,
    });
  });

  it('turns tool errors into ok:false and still emits the result', async () => {
    const execute = vi.fn().mockRejectedValue(new Error('boom'));
    const registry = createToolRegistry([makeTool({ execute })]);
    const emit = vi.fn();
    expect(await registry.run('calculator', { n: 1 }, { emit })).toEqual({
      ok: false,
      error: 'boom',
    });
    expect(emit).toHaveBeenLastCalledWith('tool:result', {
      tool: 'calculator',
      ok: false,
      error: 'boom',
    });
  });

  it('emits tool:called and tool:result with a summary', async () => {
    const registry = createToolRegistry([makeTool()]);
    const emit = vi.fn();
    await registry.run('calculator', { n: 3 }, { emit });
    expect(emit.mock.calls).toEqual([
      ['tool:called', { tool: 'calculator', input: { n: 3 } }],
      ['tool:result', { tool: 'calculator', ok: true, summary: 'got 6' }],
    ]);
  });

  it('charges the tool budget and throws when it is spent', async () => {
    const registry = createToolRegistry([makeTool()]);
    const budget = createBudget({ maxToolCalls: 1 });
    await registry.run('calculator', { n: 1 }, { budget });
    await expect(registry.run('calculator', { n: 1 }, { budget })).rejects.toMatchObject({
      code: 'BUDGET_EXCEEDED',
    });
  });

  it('does not charge the budget for invalid input', async () => {
    const registry = createToolRegistry([makeTool()]);
    const budget = createBudget({ maxToolCalls: 1 });
    await registry.run('calculator', { n: 'bad' }, { budget });
    expect(budget.snapshot().used.toolCalls).toBe(0);
  });

  it('refuses duplicate names', () => {
    expect(() => createToolRegistry([makeTool(), makeTool()])).toThrow(/already registered/);
  });
});

describe('registry.describe', () => {
  it('lists only the tools an agent may use, with JSON schema', () => {
    const registry = createToolRegistry([makeTool()]);
    const [tool] = registry.describe(AGENTS.ANALYST);
    expect(tool).toMatchObject({ name: 'calculator', description: 'test tool' });
    expect(tool.parameters.properties.n.type).toBe('number');
    expect(tool.parameters.$schema).toBeUndefined();
    expect(registry.describe(AGENTS.PLANNER)).toEqual([]);
  });
});
