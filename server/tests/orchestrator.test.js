import { describe, expect, it, vi } from 'vitest';
import { BudgetExceededError } from '../src/services/llm/budgetGuard.js';
import { boom, gate, RESEARCH_ID, setup, stubAgents } from './helpers/orchestratorKit.js';

const taskStatuses = (repo) =>
  Object.fromEntries([...repo.state.tasks].map(([key, task]) => [key, task.status]));

describe('orchestrator: normal run', () => {
  it('plans, runs tasks, verifies, writes the report, and saves everything', async () => {
    const { run, repo, types, agents } = setup();
    await run();

    expect(repo.state.research).toMatchObject({ status: 'done', finalReport: { title: 'Title' } });
    expect(repo.state.research.usage).toBeTruthy();
    expect(taskStatuses(repo)).toEqual({
      t1: 'done',
      t2: 'done',
      t3: 'done',
      verify: 'done',
      report: 'done',
    });
    expect(repo.state.agentRuns.map((r) => r.taskKey).sort()).toEqual([
      'report',
      't1',
      't2',
      't3',
      'verify',
    ]);
    expect(repo.state.snapshot.claims).toHaveLength(3);
    // 3 found by the tasks, 3 more by the fact check.
    expect(repo.state.snapshot.sources).toHaveLength(6);
    expect(agents.planner.run).toHaveBeenCalledWith(
      { id: 'plan', goal: 'Does sleep affect memory?' },
      expect.anything(),
    );

    const all = types();
    expect(all[0]).toBe('plan:created');
    expect(all.at(-1)).toBe('report:ready');
    expect(all.filter((t) => t === 'task:started')).toHaveLength(5);
    expect(all.filter((t) => t === 'task:done')).toHaveLength(5);
    expect(all).toContain('factcheck:result');
    expect(all.filter((t) => t === 'claim:added')).toHaveLength(3);
  });

  it('saves every event to the database', async () => {
    const { run, repo, bus } = setup();
    await run();
    expect(repo.state.events.map((e) => e.id)).toEqual(bus.replay(RESEARCH_ID).map((e) => e.id));
  });

  it('saves the report before announcing it', async () => {
    const { run, repo, bus } = setup();
    let statusAtAnnounce;
    bus.subscribe(RESEARCH_ID, (event) => {
      if (event.type === 'report:ready') statusAtAnnounce = repo.state.research.status;
    });
    await run();
    expect(statusAtAnnounce).toBe('done');
  });

  it('runs tasks only after the tasks they depend on', async () => {
    const { run, types, bus } = setup();
    await run();
    const log = bus
      .replay(RESEARCH_ID)
      .filter((e) => e.type.startsWith('task:'))
      .map((e) => `${e.type}:${e.payload.taskId}`);

    const at = (entry) => log.indexOf(entry);
    expect(at('task:done:t1')).toBeLessThan(at('task:started:t3'));
    expect(at('task:done:t2')).toBeLessThan(at('task:started:t3'));
    expect(at('task:done:t3')).toBeLessThan(at('task:started:verify'));
    expect(at('task:done:verify')).toBeLessThan(at('task:started:report'));
    expect(types()).toBeTruthy();
  });

  it('runs independent tasks at the same time', async () => {
    let running = 0;
    let peak = 0;
    const slow = async (task, context) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 15));
      running -= 1;
      return stubAgents().researcher.run(task, context);
    };
    const { run } = setup({ agents: stubAgents({ researcher: { run: vi.fn(slow) } }) });
    await run();
    expect(peak).toBe(2);
  });

  it('records tool calls and usage per task, and tags events with the task id', async () => {
    const researcher = {
      run: vi.fn(async (task, context) => {
        context.budget.chargeLlmCall();
        context.budget.addTokens(50);
        context.emit('tool:called', { tool: 'webSearch', input: { query: 'q' } }, 'researcher');
        context.budget.chargeToolCall();
        context.emit(
          'tool:result',
          { tool: 'webSearch', ok: true, summary: '2 results' },
          'researcher',
        );
        return stubAgents().researcher.run(task, context);
      }),
    };
    const { run, repo, bus } = setup({ agents: stubAgents({ researcher }) });
    await run();

    const t1 = repo.state.agentRuns.find((r) => r.taskKey === 't1');
    expect(t1).toMatchObject({
      agent: 'researcher',
      tokensUsed: 50,
      usage: { llmCalls: 1, toolCalls: 1, tokens: 50 },
      toolCalls: [{ tool: 'webSearch', ok: true, summary: '2 results' }],
    });
    const toolEvent = bus.replay(RESEARCH_ID).find((e) => e.type === 'tool:called');
    expect(toolEvent.payload.taskId).toBeDefined();
    expect(repo.state.research.usage.used.llmCalls).toBe(2);
  });

  it('keeps going if saving an event fails', async () => {
    const repo = (await import('./helpers/orchestratorKit.js')).createFakeRepo();
    repo.saveEvent.mockRejectedValue(new Error('db down'));
    const { run } = setup({ repo });
    await run();
    expect(repo.state.research.status).toBe('done');
  });
});

describe('orchestrator: failures', () => {
  it('a failed task does not stop the run; dependents still use what is left', async () => {
    const researcher = {
      run: vi.fn(async (task, context) => {
        if (task.id === 't1') throw boom('search is down');
        return stubAgents().researcher.run(task, context);
      }),
    };
    const agents = stubAgents({ researcher });
    const { run, repo, bus } = setup({ agents });
    await run();

    expect(repo.state.research.status).toBe('done');
    expect(taskStatuses(repo)).toMatchObject({ t1: 'failed', t2: 'done', t3: 'done' });
    expect(repo.state.tasks.get('t1').error).toBe('search is down');
    const failedEvent = bus
      .replay(RESEARCH_ID)
      .find((e) => e.payload.taskId === 't1' && e.type === 'task:done');
    expect(failedEvent.payload).toMatchObject({ status: 'failed', error: 'search is down' });
    expect(repo.state.agentRuns.find((r) => r.taskKey === 't1').error).toBe('search is down');
  });

  it('hides the details of unexpected errors', async () => {
    const researcher = {
      run: vi.fn(async (task, context) => {
        if (task.id === 't1') throw new TypeError('secret internals');
        return stubAgents().researcher.run(task, context);
      }),
    };
    const { run, repo } = setup({ agents: stubAgents({ researcher }) });
    await run();
    expect(repo.state.tasks.get('t1').error).toBe('The agent hit an unexpected error');
  });

  it('skips a task when everything it depends on failed', async () => {
    const researcher = {
      run: vi.fn(async (task, context) => {
        if (task.id !== 't9') throw boom();
        return stubAgents().researcher.run(task, context);
      }),
    };
    const planner = {
      run: vi.fn(async () => ({
        plan: {
          tasks: [
            { id: 't1', agent: 'researcher', goal: 'a', dependsOn: [] },
            { id: 't2', agent: 'researcher', goal: 'b', dependsOn: ['t1'] },
            { id: 't9', agent: 'researcher', goal: 'c', dependsOn: [] },
          ],
        },
      })),
    };
    const { run, repo, bus } = setup({ agents: stubAgents({ researcher, planner }) });
    await run();

    expect(taskStatuses(repo)).toMatchObject({ t1: 'failed', t2: 'skipped', t9: 'done' });
    expect(repo.state.tasks.get('t2').error).toBe('All tasks it depends on failed');
    expect(researcher.run).toHaveBeenCalledTimes(2);
    expect(
      bus.replay(RESEARCH_ID).find((e) => e.payload.taskId === 't2' && e.type === 'task:done')
        .payload.status,
    ).toBe('skipped');
  });

  it('fails the run when no task produced any evidence', async () => {
    const failing = {
      run: vi.fn(async () => {
        throw boom();
      }),
    };
    const { run, repo, types, bus } = setup({
      agents: stubAgents({ researcher: failing, analyst: failing }),
    });
    await run();

    expect(repo.state.research).toMatchObject({
      status: 'failed',
      error: { code: 'NO_EVIDENCE' },
    });
    expect(types().at(-1)).toBe('run:failed');
    expect(bus.replay(RESEARCH_ID).at(-1).payload).toMatchObject({
      code: 'NO_EVIDENCE',
      cancelled: false,
    });
    expect(repo.state.snapshot).toBeTruthy();
    expect(types()).not.toContain('report:ready');
  });

  it('falls back to a single researcher task when planning fails', async () => {
    const planner = {
      run: vi.fn(async () => {
        throw boom('bad plan');
      }),
    };
    const { run, repo, agents } = setup({ agents: stubAgents({ planner }) });
    await run();

    expect([...repo.state.tasks.keys()]).toEqual(['t1', 'verify', 'report']);
    expect(agents.researcher.run).toHaveBeenCalledWith(
      expect.objectContaining({ goal: 'Does sleep affect memory?' }),
      expect.anything(),
    );
    expect(repo.state.research.status).toBe('done');
  });

  it('fails the run when the budget is gone before planning', async () => {
    const planner = {
      run: vi.fn(async () => {
        throw new BudgetExceededError('llmCalls', 0);
      }),
    };
    const { run, repo } = setup({ agents: stubAgents({ planner }) });
    await run();
    expect(repo.state.research).toMatchObject({
      status: 'failed',
      error: { code: 'BUDGET_EXCEEDED' },
    });
  });

  it('stops starting new tasks once the budget is reached, then still finishes', async () => {
    const researcher = {
      run: vi.fn(async (task, context) => {
        if (task.id === 't1') throw new BudgetExceededError('toolCalls', 1);
        return stubAgents().researcher.run(task, context);
      }),
    };
    const { run, repo } = setup({ agents: stubAgents({ researcher }) });
    await run();

    expect(taskStatuses(repo)).toMatchObject({ t1: 'failed', t2: 'done', t3: 'skipped' });
    expect(repo.state.tasks.get('t3').error).toBe('Run budget reached');
    expect(repo.state.research.status).toBe('done');
  });

  it('skips verification and writes a no-model report when the model budget is spent', async () => {
    const { run, repo, agents } = setup({ budget: { maxLlmCalls: 0 } });
    await run();

    expect(taskStatuses(repo)).toMatchObject({ verify: 'skipped', report: 'skipped' });
    expect(agents.factChecker.run).not.toHaveBeenCalled();
    expect(agents.summarizer.run).not.toHaveBeenCalled();
    const report = repo.state.research.finalReport;
    expect(report.limitations[0]).toMatch(/without the language model: run budget reached/);
    expect(report.sections.uncertain).toHaveLength(3);
    expect(repo.state.research.status).toBe('done');
  });

  it('writes a no-model report when the summarizer fails', async () => {
    const summarizer = {
      run: vi.fn(async () => {
        throw boom();
      }),
    };
    const { run, repo } = setup({ agents: stubAgents({ summarizer }) });
    await run();

    expect(repo.state.tasks.get('report').status).toBe('failed');
    expect(repo.state.research.status).toBe('done');
    expect(repo.state.research.finalReport.answer).toMatch(
      /summary could not be produced \(the summarizer failed\)/,
    );
    expect(repo.state.research.finalReport.sections.verified).toHaveLength(3);
  });

  it('still verifies and reports when the fact checker fails', async () => {
    const factChecker = {
      run: vi.fn(async () => {
        throw boom();
      }),
    };
    const { run, repo } = setup({ agents: stubAgents({ factChecker }) });
    await run();
    expect(taskStatuses(repo)).toMatchObject({ verify: 'failed', report: 'done' });
    expect(repo.state.research.status).toBe('done');
  });
});

describe('orchestrator: control', () => {
  it('cancels after the current step and closes open tasks', async () => {
    const hold = gate();
    const researcher = {
      run: vi.fn(async (task, context) => {
        await hold.promise;
        return stubAgents().researcher.run(task, context);
      }),
    };
    const { run, orchestrator, repo, agents, bus } = setup({ agents: stubAgents({ researcher }) });

    const done = run();
    await vi.waitFor(() => expect(researcher.run).toHaveBeenCalledTimes(2));
    expect(orchestrator.cancel(RESEARCH_ID)).toBe(true);
    hold.release();
    await done;

    expect(repo.state.research).toMatchObject({
      status: 'cancelled',
      error: { code: 'CANCELLED' },
    });
    expect(agents.analyst.run).not.toHaveBeenCalled();
    expect(taskStatuses(repo)).toMatchObject({ t1: 'done', t2: 'done', t3: 'skipped' });
    expect(bus.replay(RESEARCH_ID).at(-1)).toMatchObject({
      type: 'run:failed',
      payload: { code: 'CANCELLED', cancelled: true },
    });
  });

  it('cannot cancel a run that is not active', async () => {
    const { orchestrator, run } = setup();
    expect(orchestrator.cancel(RESEARCH_ID)).toBe(false);
    await run();
    expect(orchestrator.cancel(RESEARCH_ID)).toBe(false);
  });

  it('limits how many runs are active at once', async () => {
    const hold = gate();
    const planner = {
      run: vi.fn(async () => {
        await hold.promise;
        return stubAgents().planner.run();
      }),
    };
    const { orchestrator, job, run } = setup({ agents: stubAgents({ planner }), maxActiveRuns: 1 });

    const first = run();
    expect(orchestrator.hasCapacity()).toBe(false);
    expect(orchestrator.isActive(job.id)).toBe(true);
    expect(() => orchestrator.start({ ...job, id: 'other' })).toThrowError(
      /Too many research runs/,
    );

    hold.release();
    await first;
    expect(orchestrator.hasCapacity()).toBe(true);
    expect(orchestrator.isActive(job.id)).toBe(false);
  });

  it('never rejects, even if the database fails mid-run', async () => {
    const repo = (await import('./helpers/orchestratorKit.js')).createFakeRepo();
    repo.createTasks.mockRejectedValue(new Error('db down'));
    const { run, types } = setup({ repo });
    await expect(run()).resolves.toBeUndefined();
    expect(types().at(-1)).toBe('run:failed');
  });
});
