import { describe, expect, it } from 'vitest';
import { initialRunState, reduceEvent } from '../src/store/runReducer.js';
import {
  isTerminal,
  selectAgents,
  selectCritiqueRounds,
  selectProgress,
  selectTaskList,
} from '../src/store/runSelectors.js';
import { ev } from './helpers/kit.jsx';

const build = (events, connection = 'open') =>
  events.reduce(reduceEvent, { ...initialRunState('r1'), connection });

const plan = ev(1, 'plan:created', {
  tasks: [
    { id: 't1', agent: 'researcher', goal: 'A', dependsOn: [] },
    { id: 't2', agent: 'researcher', goal: 'B', dependsOn: [] },
    { id: 't3', agent: 'analyst', goal: 'C', dependsOn: ['t1', 't2'] },
  ],
});
const status = (state, role) => selectAgents(state).find((a) => a.role === role);

describe('selectAgents', () => {
  it('shows the planner working until the plan arrives', () => {
    expect(status(build([]), 'planner').status).toBe('running');
    expect(status(build([], 'idle'), 'planner').status).toBe('idle');
    expect(status(build([plan]), 'planner').status).toBe('done');
  });

  it('marks agents waiting, running, done', () => {
    let state = build([plan]);
    expect(status(state, 'researcher').status).toBe('waiting');
    expect(status(state, 'summarizer').status).toBe('idle');

    state = build([plan, ev(2, 'task:started', { taskId: 't1', goal: 'A' }, 'researcher')]);
    expect(status(state, 'researcher')).toMatchObject({
      status: 'running',
      activeGoal: 'A',
      runningCount: 1,
    });

    state = build([
      plan,
      ev(2, 'task:done', { taskId: 't1', status: 'done' }, 'researcher'),
      ev(3, 'task:done', { taskId: 't2', status: 'done' }, 'researcher'),
    ]);
    expect(status(state, 'researcher')).toMatchObject({
      status: 'done',
      doneCount: 2,
      taskCount: 2,
    });
  });

  it('marks an agent failed only when all its tasks failed', () => {
    const one = build([
      plan,
      ev(2, 'task:done', { taskId: 't1', status: 'failed' }, 'researcher'),
      ev(3, 'task:done', { taskId: 't2', status: 'done' }, 'researcher'),
    ]);
    expect(status(one, 'researcher').status).toBe('done');

    const all = build([
      plan,
      ev(2, 'task:done', { taskId: 't1', status: 'failed' }, 'researcher'),
      ev(3, 'task:done', { taskId: 't2', status: 'failed' }, 'researcher'),
    ]);
    expect(status(all, 'researcher').status).toBe('failed');
  });

  it('does not leave agents waiting once the run has ended', () => {
    const state = build([plan, ev(2, 'run:failed', { error: 'x', cancelled: false })]);
    expect(status(state, 'researcher').status).toBe('idle');
  });

  it('fails the planner when the run fails before a plan', () => {
    const state = build([ev(1, 'run:failed', { error: 'x', cancelled: false })]);
    expect(status(state, 'planner').status).toBe('failed');
  });

  it('shows fact checker and summarizer from the verify and report tasks', () => {
    const state = build([
      plan,
      ev(2, 'task:started', { taskId: 'verify', goal: 'Check' }, 'factChecker'),
      ev(3, 'task:started', { taskId: 'report', goal: 'Write' }, 'summarizer'),
    ]);
    expect(status(state, 'factChecker').status).toBe('running');
    expect(status(state, 'summarizer').status).toBe('running');
  });

  it('returns the six agents in order', () => {
    expect(selectAgents(build([])).map((a) => a.role)).toEqual([
      'planner',
      'researcher',
      'analyst',
      'factChecker',
      'critic',
      'summarizer',
    ]);
  });
});

describe('critic status and rounds', () => {
  const challenge = ev(
    5,
    'critic:challenge',
    {
      taskId: 'critic-r1',
      round: 1,
      gaps: ['g'],
      followUps: [{ id: 'r1-f1', agent: 'researcher', goal: 'More', status: 'pending' }],
    },
    'critic',
  );

  it('shows the Critic working, then done', () => {
    const working = build([
      plan,
      ev(2, 'task:started', { taskId: 'critic-r1', goal: 'Challenge' }, 'critic'),
    ]);
    expect(status(working, 'critic').status).toBe('running');
    const done = build([
      plan,
      ev(2, 'task:done', { taskId: 'critic-r1', status: 'done' }, 'critic'),
    ]);
    expect(status(done, 'critic').status).toBe('done');
    expect(status(build([plan]), 'critic').status).toBe('idle');
  });

  it('gives the live status of each follow-up in a round', () => {
    const pending = build([plan, challenge]);
    expect(selectCritiqueRounds(pending)[0].followUps[0].status).toBe('pending');

    const running = build([
      plan,
      challenge,
      ev(6, 'task:started', { taskId: 'r1-f1', goal: 'More' }, 'researcher'),
    ]);
    expect(selectCritiqueRounds(running)[0].followUps[0].status).toBe('running');

    const done = build([
      plan,
      challenge,
      ev(6, 'task:done', { taskId: 'r1-f1', status: 'done' }, 'researcher'),
    ]);
    expect(selectCritiqueRounds(done)[0].followUps[0].status).toBe('done');
  });
});

describe('task list and progress', () => {
  it('lists tasks in plan order and counts finished ones', () => {
    const state = build([
      plan,
      ev(2, 'task:done', { taskId: 't1', status: 'done' }, 'researcher'),
      ev(3, 'task:done', { taskId: 't3', status: 'skipped' }, 'analyst'),
    ]);
    expect(selectTaskList(state).map((t) => t.id)).toEqual(['t1', 't2', 't3']);
    expect(selectProgress(state)).toEqual({ finished: 2, total: 3 });
  });

  it('knows which statuses are final', () => {
    expect(['done', 'failed', 'cancelled'].every(isTerminal)).toBe(true);
    expect(['planning', 'running'].some(isTerminal)).toBe(false);
  });
});
