import { describe, expect, it } from 'vitest';
import { buildGraph, layoutGraph } from '../src/utils/graph.js';
import { initialRunState, reduceEvent } from '../src/store/runReducer.js';
import { replayState } from '../src/store/runReplay.js';
import { ev } from './helpers/kit.jsx';

const t = (id, extra = {}) => ({
  id,
  agent: 'researcher',
  goal: id,
  status: 'done',
  dependsOn: [],
  round: 1,
  ...extra,
});
const edgeList = (graph) =>
  graph.edges.map((e) => `${e.from}->${e.to}${e.kind === 'followup' ? ' (dashed)' : ''}`);

describe('buildGraph', () => {
  it('starts from a planner node, and hangs tasks without parents on it', () => {
    const graph = buildGraph({
      tasks: [t('t1'), t('t2'), t('t3', { dependsOn: ['t1', 't2'] })],
      planned: true,
    });

    expect(graph.nodes.map((n) => n.id)).toEqual(['plan', 't1', 't2', 't3']);
    expect(graph.nodes[0]).toMatchObject({ agent: 'planner', status: 'done' });
    expect(edgeList(graph)).toEqual(['plan->t1', 'plan->t2', 't1->t3', 't2->t3']);
  });

  it('shows the planner as working until the plan exists', () => {
    expect(buildGraph({ tasks: [], planned: false }).nodes[0].status).toBe('running');
  });

  it('links a follow-up to the Critic that asked, with a dashed edge and no planner edge', () => {
    const graph = buildGraph({
      tasks: [
        t('t1'),
        t('verify', { agent: 'factChecker', dependsOn: ['t1'] }),
        t('critic-r1', { agent: 'critic', dependsOn: ['verify'] }),
        t('r1-f1', { spawnedBy: 'critic-r1' }),
        t('verify-r1', { agent: 'factChecker', dependsOn: ['r1-f1'] }),
        t('critic-r2', { agent: 'critic', dependsOn: ['verify-r1'], round: 2 }),
        t('report', { agent: 'summarizer', dependsOn: ['critic-r2'] }),
      ],
      planned: true,
    });

    expect(edgeList(graph)).toEqual([
      'plan->t1',
      't1->verify',
      'verify->critic-r1',
      'critic-r1->r1-f1 (dashed)',
      'r1-f1->verify-r1',
      'verify-r1->critic-r2',
      'critic-r2->report',
    ]);
  });

  it('leaves out links to tasks that have not appeared yet', () => {
    const graph = buildGraph({ tasks: [t('verify', { dependsOn: ['t1', 't2'] })], planned: true });
    expect(edgeList(graph)).toEqual([]);
  });

  it('gives every edge a unique id', () => {
    const graph = buildGraph({ tasks: [t('t1'), t('t2', { dependsOn: ['t1'] })], planned: true });
    expect(new Set(graph.edges.map((e) => e.id)).size).toBe(graph.edges.length);
  });
});

describe('layoutGraph', () => {
  const place = (tasks) => {
    const nodes = layoutGraph(buildGraph({ tasks, planned: true }));
    return Object.fromEntries(nodes.map((n) => [n.id, n.position]));
  };

  it('puts each step one column to the right of its parents', () => {
    const p = place([
      t('t1'),
      t('t2'),
      t('t3', { dependsOn: ['t1', 't2'] }),
      t('t4', { dependsOn: ['t3'] }),
    ]);
    expect(p.plan.x).toBe(0);
    expect(p.t1.x).toBe(p.plan.x + 280);
    expect(p.t3.x).toBe(p.t1.x + 280);
    expect(p.t4.x).toBe(p.t3.x + 280);
  });

  it('stacks tasks of one column around the middle', () => {
    const p = place([t('t1'), t('t2'), t('t3')]);
    expect(p.t1.x).toBe(p.t2.x);
    expect(p.t2.y).toBe(0);
    expect(p.t1.y).toBe(-p.t3.y);
    expect(p.t1.y).toBeLessThan(p.t2.y);
  });

  it('places follow-ups after the Critic that asked, and uses the longest path', () => {
    const p = place([
      t('t1'),
      t('critic-r1', { dependsOn: ['t1'] }),
      t('r1-f1', { spawnedBy: 'critic-r1' }),
      t('report', { dependsOn: ['t1', 'r1-f1'] }),
    ]);
    expect(p['r1-f1'].x).toBeGreaterThan(p['critic-r1'].x);
    expect(p.report.x).toBeGreaterThan(p['r1-f1'].x);
  });

  it('does not loop forever on a broken (cyclic) graph', () => {
    const nodes = layoutGraph({
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'a' },
      ],
    });
    expect(nodes).toHaveLength(2);
    expect(nodes.every((n) => Number.isFinite(n.position.x))).toBe(true);
  });
});

describe('replayState', () => {
  const events = [
    ev(
      1,
      'plan:created',
      { tasks: [{ id: 't1', agent: 'researcher', goal: 'A', dependsOn: [] }] },
      'planner',
    ),
    ev(2, 'task:started', { taskId: 't1', goal: 'A' }, 'researcher'),
    ev(3, 'task:done', { taskId: 't1', status: 'done' }, 'researcher'),
    ev(4, 'report:ready', { title: 'T' }, 'summarizer'),
  ];

  it('shows the run as it was after the first N events', () => {
    expect(replayState(events, 0).planned).toBe(false);
    expect(replayState(events, 2).tasks.t1.status).toBe('running');
    expect(replayState(events, 3).tasks.t1.status).toBe('done');
    expect(replayState(events, 3).status).toBe('running');
    expect(replayState(events, 4).status).toBe('done');
  });

  it('matches what the live reducer built from the same events', () => {
    const live = events.reduce(reduceEvent, initialRunState('x'));
    const replay = replayState(events, events.length);
    expect(replay.tasks).toEqual(live.tasks);
    expect(replay.status).toBe(live.status);
  });

  it('copes with a count past the end', () => {
    expect(replayState(events, 99).lastEventId).toBe(4);
  });
});
