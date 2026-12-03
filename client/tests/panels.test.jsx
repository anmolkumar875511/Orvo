import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AgentStatusBar } from '../src/components/agents/AgentStatusBar.jsx';
import { TaskList } from '../src/components/agents/TaskList.jsx';
import { EventTimeline } from '../src/components/timeline/EventTimeline.jsx';
import { initialRunState, reduceEvent } from '../src/store/runReducer.js';
import { selectAgents, selectProgress, selectTaskList } from '../src/store/runSelectors.js';
import { toFeed } from '../src/utils/feed.js';
import { ev } from './helpers/kit.jsx';

const state = [
  ev(
    1,
    'plan:created',
    {
      tasks: [
        { id: 't1', agent: 'researcher', goal: 'Find A', dependsOn: [] },
        { id: 't2', agent: 'researcher', goal: 'Find B', dependsOn: [] },
        { id: 't3', agent: 'analyst', goal: 'Compare', dependsOn: ['t1', 't2'] },
      ],
    },
    'planner',
  ),
  ev(2, 'task:started', { taskId: 't1', goal: 'Find A' }, 'researcher'),
  ev(
    3,
    'tool:called',
    { taskId: 't1', tool: 'webSearch', input: { query: 'sleep memory' } },
    'researcher',
  ),
  ev(
    4,
    'tool:result',
    { taskId: 't1', tool: 'webSearch', ok: true, summary: '5 results' },
    'researcher',
  ),
  ev(5, 'task:done', { taskId: 't1', status: 'done', summary: 'Found A', claims: 2 }, 'researcher'),
  ev(6, 'task:started', { taskId: 't2', goal: 'Find B' }, 'researcher'),
  ev(7, 'task:done', { taskId: 't2', status: 'failed', error: 'search is down' }, 'researcher'),
].reduce(reduceEvent, { ...initialRunState('r1'), connection: 'open' });

describe('AgentStatusBar', () => {
  it('shows every agent with its state and what it is doing', () => {
    render(<AgentStatusBar agents={selectAgents(state)} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(6);

    expect(within(items[0]).getByText('Planner')).toBeInTheDocument();
    expect(within(items[0]).getByText('Done')).toBeInTheDocument();
    expect(within(items[1]).getByText('Researcher')).toBeInTheDocument();
    expect(within(items[1]).getByText('1/2 done')).toBeInTheDocument();
    expect(within(items[2]).getByText('Waiting')).toBeInTheDocument();
    expect(within(items[4]).getByText('Critic')).toBeInTheDocument();
    expect(within(items[4]).getByText('Not needed')).toBeInTheDocument();
  });

  it('shows the goal of a working agent', () => {
    const running = reduceEvent(
      state,
      ev(8, 'task:started', { taskId: 't3', goal: 'Compare results' }, 'analyst'),
    );
    render(<AgentStatusBar agents={selectAgents(running)} />);
    const analyst = screen.getAllByRole('listitem')[2];
    expect(analyst).toHaveTextContent('Working');
    expect(analyst).toHaveTextContent('Compare results');
  });
});

describe('TaskList', () => {
  it('lists tasks with progress, agent, duration and errors', () => {
    render(<TaskList tasks={selectTaskList(state)} progress={selectProgress(state)} />);

    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Find A');
    expect(rows[0]).toHaveTextContent('t1 · Researcher · 3.0 s');
    expect(rows[1]).toHaveTextContent('search is down');
    expect(rows[2]).toHaveTextContent('t3 · Analyst');
  });

  it('explains the empty state', () => {
    render(<TaskList tasks={[]} progress={{ finished: 0, total: 0 }} />);
    expect(screen.getByText('Tasks appear once the plan is ready.')).toBeInTheDocument();
  });
});

describe('EventTimeline', () => {
  const feed = toFeed({ events: state.events, toolCalls: state.toolCalls });

  it('shows the latest event first', () => {
    render(<EventTimeline feed={feed} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('t2 failed');
    expect(rows.at(-1)).toHaveTextContent('Plan ready: 3 task(s)');
  });

  it('shows a tool call with its query, result and agent', () => {
    render(<EventTimeline feed={feed} />);
    const tool = screen.getByText('webSearch').closest('li');
    expect(tool).toHaveTextContent('Researcher used a tool');
    expect(tool).toHaveTextContent('sleep memory');
    expect(tool).toHaveTextContent('5 results');
  });

  it('shows time since the start of the run', () => {
    render(<EventTimeline feed={feed} />);
    expect(screen.getAllByText('+0.0 s').length).toBeGreaterThan(0);
    expect(screen.getByText('+5.0 s')).toBeInTheDocument();
  });

  it('waits politely when nothing has happened yet', () => {
    render(<EventTimeline feed={[]} />);
    expect(screen.getByText('Waiting for the first event…')).toBeInTheDocument();
  });
});
