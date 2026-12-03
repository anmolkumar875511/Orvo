import { describe, expect, it } from 'vitest';
import { initialRunState, reduceEvent } from '../src/store/runReducer.js';
import { ev } from './helpers/kit.jsx';

const apply = (events, state = initialRunState('r1')) => events.reduce(reduceEvent, state);

const plan = ev(
  1,
  'plan:created',
  {
    tasks: [
      { id: 't1', agent: 'researcher', goal: 'Find A', dependsOn: [] },
      { id: 't2', agent: 'analyst', goal: 'Compare', dependsOn: ['t1'] },
    ],
  },
  'planner',
);

describe('reduceEvent', () => {
  it('starts in the planning state', () => {
    expect(initialRunState('r1')).toMatchObject({ status: 'planning', planned: false, tasks: {} });
  });

  it('plan:created fills the task list as pending and starts the run', () => {
    const state = apply([plan]);
    expect(state.status).toBe('running');
    expect(state.planned).toBe(true);
    expect(state.taskOrder).toEqual(['t1', 't2']);
    expect(state.tasks.t2).toMatchObject({
      agent: 'analyst',
      status: 'pending',
      dependsOn: ['t1'],
    });
  });

  it('follows a task from start to done', () => {
    const state = apply([
      plan,
      ev(2, 'task:started', { taskId: 't1', goal: 'Find A' }, 'researcher'),
      ev(
        3,
        'task:done',
        { taskId: 't1', status: 'done', summary: 'Found it', claims: 2 },
        'researcher',
      ),
    ]);
    expect(state.tasks.t1).toMatchObject({
      status: 'done',
      startedAt: 3000,
      endedAt: 4000,
      summary: 'Found it',
      claimCount: 2,
    });
  });

  it('adds verify and report tasks when they start, using the event agent', () => {
    const state = apply([
      plan,
      ev(2, 'task:started', { taskId: 'verify', goal: 'Check claims' }, 'factChecker'),
    ]);
    expect(state.tasks.verify).toMatchObject({ agent: 'factChecker', status: 'running' });
    expect(state.taskOrder).toEqual(['t1', 't2', 'verify']);
  });

  it('records failed and skipped tasks with the reason', () => {
    const state = apply([
      plan,
      ev(2, 'task:done', { taskId: 't1', status: 'failed', error: 'search is down' }, 'researcher'),
      ev(
        3,
        'task:done',
        { taskId: 't2', status: 'skipped', reason: 'All tasks it depends on failed' },
        'analyst',
      ),
    ]);
    expect(state.tasks.t1).toMatchObject({ status: 'failed', error: 'search is down' });
    expect(state.tasks.t2).toMatchObject({
      status: 'skipped',
      reason: 'All tasks it depends on failed',
    });
  });

  it('matches each tool result to its own call, in order, per task', () => {
    const call = (id, taskId, query) =>
      ev(id, 'tool:called', { taskId, tool: 'webSearch', input: { query } }, 'researcher');
    const state = apply([
      call(2, 't1', 'a'),
      call(3, 't2', 'b'),
      call(4, 't1', 'c'),
      ev(
        5,
        'tool:result',
        { taskId: 't2', tool: 'webSearch', ok: true, summary: '3 results' },
        'researcher',
      ),
      ev(
        6,
        'tool:result',
        { taskId: 't1', tool: 'webSearch', ok: false, error: 'down' },
        'researcher',
      ),
    ]);
    const byId = Object.fromEntries(state.toolCalls.map((c) => [c.id, c]));
    expect(byId[3]).toMatchObject({ status: 'done', summary: '3 results' });
    expect(byId[2]).toMatchObject({ status: 'failed', error: 'down' });
    expect(byId[4].status).toBe('running');
  });

  it('keeps each claim once', () => {
    const claim = { id: 'c1', text: 'A fact', sourceIds: ['s1'], taskId: 't1' };
    const state = apply([
      ev(1, 'claim:added', claim, 'researcher'),
      ev(2, 'claim:added', claim, 'researcher'),
    ]);
    expect(state.claims).toHaveLength(1);
  });

  it('stores the fact check summary and the round', () => {
    const state = apply([
      ev(1, 'factcheck:result', { checked: 3, verified: 2, conflicting: 0, uncertain: 1 }),
      ev(2, 'round:started', { round: 2 }),
    ]);
    expect(state.factcheck).toMatchObject({ verified: 2 });
    expect(state.round).toBe(2);
  });

  it('ends the run on report:ready and on run:failed', () => {
    expect(apply([plan, ev(2, 'report:ready', { title: 'T' })]).status).toBe('done');

    const failed = apply([
      plan,
      ev(2, 'run:failed', { error: 'No evidence', code: 'NO_EVIDENCE', cancelled: false }),
    ]);
    expect(failed).toMatchObject({
      status: 'failed',
      error: { message: 'No evidence', code: 'NO_EVIDENCE' },
    });

    const cancelled = apply([
      plan,
      ev(2, 'run:failed', { error: 'Cancelled by the user', code: 'CANCELLED', cancelled: true }),
    ]);
    expect(cancelled.status).toBe('cancelled');
  });

  it('ignores events it has already seen, so a replay after reconnect is harmless', () => {
    const events = [plan, ev(2, 'task:started', { taskId: 't1', goal: 'Find A' }, 'researcher')];
    const once = apply(events);
    const twice = apply(events, once);
    expect(twice).toBe(once);
    expect(twice.events).toHaveLength(2);
  });

  it('moves past unknown event types without breaking', () => {
    const state = apply([ev(1, 'future:event', { anything: 1 })]);
    expect(state.lastEventId).toBe(1);
    expect(state.events).toHaveLength(1);
  });

  it('keeps only the newest 600 events', () => {
    const many = Array.from({ length: 650 }, (_, i) => ev(i + 1, 'round:started', { round: 1 }));
    const state = apply(many);
    expect(state.events).toHaveLength(600);
    expect(state.events[0].id).toBe(51);
  });

  it('records a Critic challenge and adds its follow-up tasks, linked to the Critic', () => {
    const state = apply([
      plan,
      ev(
        2,
        'critic:challenge',
        {
          taskId: 'critic-r1',
          round: 1,
          gaps: ['No data on children'],
          conflicts: [],
          weakClaims: [{ claimId: 'c1', reason: 'One source' }],
          followUps: [
            { id: 'r1-f1', agent: 'researcher', goal: 'Find data on children', status: 'pending' },
          ],
        },
        'critic',
      ),
    ]);

    expect(state.critiques).toEqual([
      expect.objectContaining({ round: 1, taskId: 'critic-r1', gaps: ['No data on children'] }),
    ]);
    expect(state.tasks['r1-f1']).toMatchObject({
      agent: 'researcher',
      goal: 'Find data on children',
      status: 'pending',
      spawnedBy: 'critic-r1',
      round: 1,
    });
    expect(state.taskOrder).toEqual(['t1', 't2', 'r1-f1']);
  });

  it('replaces a round that is announced again, and tolerates a partial payload', () => {
    const challenge = (id, gaps) =>
      ev(id, 'critic:challenge', { taskId: 'critic-r1', round: 1, gaps }, 'critic');
    const state = apply([challenge(1, ['a']), challenge(2, ['b'])]);
    expect(state.critiques).toHaveLength(1);
    expect(state.critiques[0]).toMatchObject({
      gaps: ['b'],
      followUps: [],
      conflicts: [],
      weakClaims: [],
    });
  });

  it('keeps the dependencies, round and parent of tasks that start later (verify, critic, report)', () => {
    const state = apply([
      plan,
      ev(
        2,
        'task:started',
        {
          taskId: 'critic-r1',
          goal: 'Challenge',
          dependsOn: ['verify'],
          spawnedBy: null,
          round: 1,
        },
        'critic',
      ),
      ev(
        3,
        'task:started',
        { taskId: 'r2-f1', goal: 'More', dependsOn: [], spawnedBy: 'critic-r2', round: 2 },
        'researcher',
      ),
    ]);
    expect(state.tasks['critic-r1']).toMatchObject({ dependsOn: ['verify'], round: 1 });
    expect(state.tasks['r2-f1']).toMatchObject({ spawnedBy: 'critic-r2', round: 2 });
  });

  it('keeps the memories the plan used', () => {
    const memory = { id: 'm1', researchId: 'old', query: 'Earlier?', summary: 'S.', score: 0.8 };
    const state = apply([ev(1, 'plan:created', { tasks: [], memories: [memory] }, 'planner')]);
    expect(state.memories).toEqual([memory]);
    expect(apply([plan]).memories).toEqual([]);
  });

  it('does not change the state it was given', () => {
    const before = initialRunState('r1');
    const snapshot = JSON.stringify(before);
    reduceEvent(before, plan);
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});
