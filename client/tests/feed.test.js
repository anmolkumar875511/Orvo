import { describe, expect, it } from 'vitest';
import { initialRunState, reduceEvent } from '../src/store/runReducer.js';
import { describeToolInput, toFeed } from '../src/utils/feed.js';
import { ev } from './helpers/kit.jsx';

const run = (events) => {
  const state = events.reduce(reduceEvent, initialRunState('r1'));
  return toFeed({ events: state.events, toolCalls: state.toolCalls });
};

describe('toFeed', () => {
  it('describes each kind of event in plain words', () => {
    const feed = run([
      ev(1, 'plan:created', { tasks: [{ id: 't1', agent: 'researcher', goal: 'A' }] }, 'planner'),
      ev(2, 'task:started', { taskId: 't1', goal: 'Find A' }, 'researcher'),
      ev(3, 'claim:added', { id: 'c1', text: 'A fact', sourceIds: [] }, 'researcher'),
      ev(4, 'task:done', { taskId: 't1', status: 'done', summary: 'Got it' }, 'researcher'),
      ev(5, 'factcheck:result', { verified: 1, conflicting: 0, uncertain: 2 }, 'factChecker'),
      ev(6, 'report:ready', { title: 'The title' }, 'summarizer'),
    ]);

    expect(feed.map((i) => [i.kind, i.title, i.detail])).toEqual([
      ['plan', 'Plan ready: 1 task(s)', undefined],
      ['task', 'Researcher started t1', 'Find A'],
      ['claim', 'Claim found', 'A fact'],
      ['task', 't1 done', 'Got it'],
      ['factcheck', 'Fact check finished', '1 verified, 0 conflicting, 2 uncertain'],
      ['report', 'Report ready', 'The title'],
    ]);
  });

  it('colors outcomes', () => {
    const feed = run([
      ev(1, 'task:done', { taskId: 't1', status: 'failed', error: 'down' }),
      ev(2, 'task:done', { taskId: 't2', status: 'skipped', reason: 'budget' }),
      ev(3, 'task:done', { taskId: 't3', status: 'done' }),
    ]);
    expect(feed.map((i) => i.tone)).toEqual(['bad', 'warn', 'ok']);
    expect(feed[0]).toMatchObject({ title: 't1 failed', detail: 'down' });
    expect(feed[1]).toMatchObject({ title: 't2 skipped', detail: 'budget' });
  });

  it('shows a tool call and its result as one row with the latest state', () => {
    const feed = run([
      ev(
        1,
        'tool:called',
        { taskId: 't1', tool: 'webSearch', input: { query: 'sleep' } },
        'researcher',
      ),
      ev(
        2,
        'tool:result',
        { taskId: 't1', tool: 'webSearch', ok: true, summary: '4 results' },
        'researcher',
      ),
    ]);
    expect(feed).toHaveLength(1);
    expect(feed[0].kind).toBe('tool');
    expect(feed[0].call).toMatchObject({ tool: 'webSearch', status: 'done', summary: '4 results' });
  });

  it('describes a Critic round, with or without follow-ups', () => {
    const withFollowUps = run([
      ev(
        1,
        'critic:challenge',
        {
          round: 1,
          gaps: ['a'],
          conflicts: [{ description: 'x' }],
          weakClaims: [],
          followUps: [{ id: 'r1-f1', agent: 'researcher', goal: 'Dig into X' }],
        },
        'critic',
      ),
    ])[0];
    expect(withFollowUps).toMatchObject({
      kind: 'critic',
      tone: 'warn',
      title: 'Critic asked for 1 follow-up task(s)',
    });
    expect(withFollowUps.detail).toBe('2 issue(s) raised · Dig into X');

    const nothing = run([
      ev(
        1,
        'critic:challenge',
        { round: 2, gaps: [], conflicts: [], weakClaims: [], followUps: [] },
        'critic',
      ),
    ])[0];
    expect(nothing).toMatchObject({
      tone: 'ok',
      title: 'Critic found nothing serious',
      detail: '',
    });
  });

  it('tells cancelled runs from failed ones', () => {
    expect(run([ev(1, 'run:failed', { error: 'x', cancelled: true })])[0].title).toBe(
      'Run cancelled',
    );
    expect(run([ev(1, 'run:failed', { error: 'x', cancelled: false })])[0].title).toBe(
      'Run failed',
    );
  });
});

describe('describeToolInput', () => {
  it('prefers the query or the expression, and shortens long input', () => {
    expect(describeToolInput('webSearch', { query: 'sleep and memory' })).toBe('sleep and memory');
    expect(describeToolInput('calculator', { expression: '2 + 2' })).toBe('2 + 2');
    expect(describeToolInput('x', { a: 1 })).toBe('{"a":1}');
    expect(describeToolInput('webSearch', { query: 'q'.repeat(200) })).toHaveLength(120);
    expect(describeToolInput('webSearch')).toBe('{}');
  });
});
