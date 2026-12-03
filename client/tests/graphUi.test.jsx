import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GraphTab } from '../src/components/graph/GraphTab.jsx';
import { NodeDetails } from '../src/components/graph/NodeDetails.jsx';
import { ReplayBar } from '../src/components/graph/ReplayBar.jsx';
import { WorkflowGraph } from '../src/components/graph/WorkflowGraph.jsx';
import { initialRunState, reduceEvent } from '../src/store/runReducer.js';
import { ev } from './helpers/kit.jsx';

vi.mock('@xyflow/react', async () => (await import('./helpers/reactflowStub.jsx')).reactFlowStub);

const stateOf = (events) =>
  events.reduce(reduceEvent, { ...initialRunState('r1'), connection: 'closed' });

const events = [
  ev(
    1,
    'plan:created',
    {
      tasks: [
        { id: 't1', agent: 'researcher', goal: 'Find the evidence', dependsOn: [] },
        { id: 't2', agent: 'analyst', goal: 'Compare the studies', dependsOn: ['t1'] },
      ],
      memories: [
        { id: 'm1', researchId: 'old', query: 'Earlier?', summary: 'Earlier finding.', score: 0.8 },
      ],
    },
    'planner',
  ),
  ev(
    2,
    'task:started',
    { taskId: 't1', goal: 'Find the evidence', dependsOn: [], round: 1 },
    'researcher',
  ),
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
  ev(
    5,
    'claim:added',
    { id: 'c1', text: 'Sleep helps memory.', sourceIds: ['s1'], taskId: 't1' },
    'researcher',
  ),
  ev(
    6,
    'task:done',
    { taskId: 't1', status: 'done', summary: 'Found it', claims: 1 },
    'researcher',
  ),
  ev(
    7,
    'task:started',
    { taskId: 'critic-r1', goal: 'Challenge', dependsOn: ['t1'], round: 1 },
    'critic',
  ),
  ev(
    8,
    'critic:challenge',
    {
      taskId: 'critic-r1',
      round: 1,
      gaps: ['No data on children'],
      conflicts: [],
      weakClaims: [],
      followUps: [
        { id: 'r1-f1', agent: 'researcher', goal: 'Find data on children', status: 'pending' },
      ],
    },
    'critic',
  ),
  ev(9, 'task:done', { taskId: 'critic-r1', status: 'done', summary: 'One gap' }, 'critic'),
  ev(10, 'task:done', { taskId: 't2', status: 'failed', error: 'search is down' }, 'analyst'),
];

describe('WorkflowGraph', () => {
  const show = (state = stateOf(events), props = {}) => {
    const onSelect = vi.fn();
    render(<WorkflowGraph state={state} selectedId={null} onSelect={onSelect} {...props} />);
    return onSelect;
  };

  it('draws the planner and every step with its agent, goal and status', () => {
    show();
    expect(screen.getAllByTestId(/^node-/).map((n) => n.dataset.testid)).toEqual([
      'node-plan',
      'node-t1',
      'node-t2',
      'node-critic-r1',
      'node-r1-f1',
    ]);

    const t1 = screen.getByTestId('node-t1');
    expect(t1).toHaveTextContent('Researcher');
    expect(t1).toHaveTextContent('Find the evidence');
    expect(within(t1).getByText('done')).toBeInTheDocument();
    expect(within(screen.getByTestId('node-t2')).getByText('failed')).toBeInTheDocument();
    expect(within(screen.getByTestId('node-r1-f1')).getByText('pending')).toBeInTheDocument();
    expect(screen.getByTestId('node-plan')).toHaveTextContent('Planner');
  });

  it('links steps by dependency, and a follow-up to its Critic with a dashed edge', () => {
    show();
    expect(screen.getByTestId('edge-plan->t1').dataset.dashed).toBe('false');
    expect(screen.getByTestId('edge-t1->t2')).toBeInTheDocument();
    expect(screen.getByTestId('edge-critic-r1->r1-f1').dataset.dashed).toBe('true');
    expect(screen.queryByTestId('edge-plan->r1-f1')).toBeNull();
  });

  it('animates the link into a step that is running', () => {
    const running = stateOf(events.slice(0, 2));
    show(running);
    expect(screen.getByTestId('edge-plan->t1').dataset.animated).toBe('true');
    expect(screen.getByTestId('edge-t1->t2').dataset.animated).toBe('false');
  });

  it('selects a step on click, and clears the selection on the background', async () => {
    const user = userEvent.setup();
    const onSelect = show();
    await user.click(screen.getByTestId('node-t1'));
    expect(onSelect).toHaveBeenLastCalledWith('t1');
    await user.click(screen.getByTestId('flow'));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it('marks the selected step', () => {
    show(stateOf(events), { selectedId: 't2' });
    expect(screen.getByTestId('node-t2').dataset.selected).toBe('true');
    expect(screen.getByTestId('node-t1').dataset.selected).toBe('false');
  });

  it('shows only the planner before the plan arrives', () => {
    show(stateOf([]));
    expect(screen.getAllByTestId(/^node-/)).toHaveLength(1);
    expect(within(screen.getByTestId('node-plan')).getByText('running')).toBeInTheDocument();
  });
});

describe('NodeDetails', () => {
  const state = stateOf(events);

  it('invites the reader to pick a step', () => {
    render(<NodeDetails state={state} nodeId={null} />);
    expect(screen.getByText(/Select a step/)).toBeInTheDocument();
  });

  it('shows what a step did: result, tools and claims', () => {
    render(<NodeDetails state={state} nodeId="t1" />);
    const card = screen.getByLabelText('Step details');
    expect(card).toHaveTextContent('Researcher');
    expect(card).toHaveTextContent('Find the evidence');
    expect(card).toHaveTextContent('Found it');
    expect(card).toHaveTextContent('webSearch');
    expect(card).toHaveTextContent('sleep memory');
    expect(card).toHaveTextContent('5 results');
    expect(card).toHaveTextContent('Claims found (1)');
    expect(card).toHaveTextContent('Sleep helps memory.');
    expect(card).toHaveTextContent('4.0 s');
  });

  it('shows why a step failed', () => {
    render(<NodeDetails state={state} nodeId="t2" />);
    expect(screen.getByLabelText('Step details')).toHaveTextContent('search is down');
  });

  it('shows the Critic’s gaps and follow-up tasks', () => {
    render(<NodeDetails state={state} nodeId="critic-r1" />);
    const card = screen.getByLabelText('Step details');
    expect(card).toHaveTextContent('Critic');
    expect(card).toHaveTextContent('No data on children');
    expect(card).toHaveTextContent('r1-f1');
    expect(card).toHaveTextContent('Find data on children');
  });

  it('shows the planner and the earlier research it used', () => {
    render(<NodeDetails state={state} nodeId="plan" />);
    const card = screen.getByLabelText('Step details');
    expect(card).toHaveTextContent('Planned 4 step(s).');
    expect(card).toHaveTextContent('Earlier finding.');
  });

  it('shows nothing for a step that does not exist (yet)', () => {
    const { container } = render(<NodeDetails state={state} nodeId="t99" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ReplayBar', () => {
  it('labels the button by what it will do', () => {
    const { rerender } = render(
      <ReplayBar total={10} value={4} playing={false} onChange={vi.fn()} onToggle={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    rerender(<ReplayBar total={10} value={4} playing onChange={vi.fn()} onToggle={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    rerender(
      <ReplayBar total={10} value={10} playing={false} onChange={vi.fn()} onToggle={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Replay' })).toBeInTheDocument();
    expect(screen.getByText('10/10')).toBeInTheDocument();
  });

  it('reports slider moves and button presses', () => {
    const onChange = vi.fn();
    const onToggle = vi.fn();
    render(
      <ReplayBar total={10} value={4} playing={false} onChange={onChange} onToggle={onToggle} />,
    );

    fireEvent.change(screen.getByLabelText('Replay position'), { target: { value: '7' } });
    expect(onChange).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(onToggle).toHaveBeenCalled();
  });
});

describe('GraphTab', () => {
  afterEach(() => vi.useRealTimers());

  const status = (id) =>
    screen.getByTestId(`node-${id}`).querySelector('[data-status]').dataset.status;

  it('shows the live graph with no replay controls while the run is going', () => {
    render(<GraphTab live={stateOf(events)} isActive />);
    expect(screen.getByTestId('flow')).toBeInTheDocument();
    expect(screen.queryByLabelText('Replay position')).toBeNull();
  });

  it('lets the reader scrub back through a finished run', () => {
    render(<GraphTab live={stateOf(events)} isActive={false} />);
    expect(screen.getByLabelText('Replay position')).toHaveValue('10');
    expect(status('t1')).toBe('done');

    fireEvent.change(screen.getByLabelText('Replay position'), { target: { value: '2' } });
    expect(status('t1')).toBe('running');
    expect(screen.queryByTestId('node-critic-r1')).toBeNull();

    fireEvent.change(screen.getByLabelText('Replay position'), { target: { value: '0' } });
    expect(screen.getAllByTestId(/^node-/)).toHaveLength(1);

    fireEvent.change(screen.getByLabelText('Replay position'), { target: { value: '10' } });
    expect(screen.getByTestId('node-r1-f1')).toBeInTheDocument();
  });

  it('plays the run back step by step, then offers to replay', () => {
    vi.useFakeTimers();
    render(<GraphTab live={stateOf(events)} isActive={false} />);

    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(screen.getByLabelText('Replay position')).toHaveValue('0');
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(450 * 2));
    expect(screen.getByLabelText('Replay position')).toHaveValue('2');
    expect(status('t1')).toBe('running');

    act(() => vi.advanceTimersByTime(450 * 20));
    expect(screen.getByLabelText('Replay position')).toHaveValue('10');
    expect(screen.getByRole('button', { name: 'Replay' })).toBeInTheDocument();
  });

  it('can pause a replay', () => {
    vi.useFakeTimers();
    render(<GraphTab live={stateOf(events)} isActive={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    act(() => vi.advanceTimersByTime(450));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    act(() => vi.advanceTimersByTime(450 * 5));
    expect(screen.getByLabelText('Replay position')).toHaveValue('1');
  });

  it('shows details of the selected step, as they were at that point of the replay', async () => {
    const user = userEvent.setup();
    render(<GraphTab live={stateOf(events)} isActive={false} />);

    await user.click(screen.getByTestId('node-t1'));
    expect(screen.getByLabelText('Step details')).toHaveTextContent('Found it');

    fireEvent.change(screen.getByLabelText('Replay position'), { target: { value: '3' } });
    const card = screen.getByLabelText('Step details');
    expect(card).not.toHaveTextContent('Found it');
    expect(card).toHaveTextContent('webSearch');
  });
});
