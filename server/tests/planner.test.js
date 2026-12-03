import { describe, expect, it } from 'vitest';
import { fallbackPlan, Planner } from '../src/services/agents/planner.js';
import { plannerOutputSchema } from '../src/validators/agent.validator.js';
import { fakeTools, makeContext, scriptedLlm } from './helpers/agentKit.js';

const tasks = [
  { id: 't1', agent: 'researcher', goal: 'Find evidence for', dependsOn: [] },
  { id: 't2', agent: 'researcher', goal: 'Find evidence against', dependsOn: [] },
  { id: 't3', agent: 'analyst', goal: 'Compare both', dependsOn: ['t1', 't2', 't1'] },
];

describe('Planner', () => {
  it('returns a plan with deduplicated dependencies and calls no tools', async () => {
    const llm = scriptedLlm([{ tasks }]);
    const planner = new Planner({ llm, tools: fakeTools() });

    const result = await planner.run({ id: 'plan', goal: 'q' }, makeContext().context);

    expect(result.plan.tasks.map((t) => t.id)).toEqual(['t1', 't2', 't3']);
    expect(result.plan.tasks[2].dependsOn).toEqual(['t1', 't2']);
    expect(result.claims).toEqual([]);
    expect(llm.chatJson).toHaveBeenCalledTimes(1);
    expect(llm.calls[0][0].content).not.toContain('# How to use tools');
  });

  it('shows the question, uploaded documents and earlier research', async () => {
    const llm = scriptedLlm([{ tasks: tasks.slice(0, 1) }]);
    const planner = new Planner({ llm, tools: fakeTools() });
    const { context } = makeContext({
      documents: [{ id: 'd1', name: 'paper.pdf' }],
      memories: [{ summary: 'Sleep study from last week' }],
    });

    await planner.run({ id: 'plan', goal: 'q' }, context);

    const user = llm.calls[0][1].content;
    expect(user).toContain('Question: Does sleep affect memory?');
    expect(user).toContain('paper.pdf');
    expect(user).toContain('Sleep study from last week');
  });

  it('offers a one-task fallback plan', () => {
    const plan = fallbackPlan('Why is the sky blue?');
    expect(plannerOutputSchema.safeParse(plan).success).toBe(true);
    expect(plan.tasks[0]).toMatchObject({ agent: 'researcher', goal: 'Why is the sky blue?' });
  });
});

describe('plannerOutputSchema', () => {
  const parse = (value) => plannerOutputSchema.safeParse(value);

  it('rejects cycles, unknown dependencies and duplicate ids', () => {
    const cycle = [
      { id: 't1', agent: 'researcher', goal: 'a', dependsOn: ['t2'] },
      { id: 't2', agent: 'researcher', goal: 'b', dependsOn: ['t1'] },
    ];
    expect(parse({ tasks: cycle }).success).toBe(false);
    expect(parse({ tasks: [{ ...tasks[0], dependsOn: ['t9'] }] }).success).toBe(false);
    expect(parse({ tasks: [tasks[0], tasks[0]] }).success).toBe(false);
  });

  it('requires analyst tasks to depend on something', () => {
    const result = parse({ tasks: [tasks[0], { ...tasks[2], dependsOn: [] }] });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toMatch(/Analyst tasks must depend/);
  });

  it('allows only researcher and analyst, and 1 to 6 tasks', () => {
    expect(parse({ tasks: [{ ...tasks[0], agent: 'critic' }] }).success).toBe(false);
    expect(parse({ tasks: [] }).success).toBe(false);
    const many = Array.from({ length: 7 }, (_, i) => ({ ...tasks[0], id: `t${i + 1}` }));
    expect(parse({ tasks: many }).success).toBe(false);
    expect(parse({ tasks: many.slice(0, 6) }).success).toBe(true);
  });
});
