import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CriticRounds } from '../src/components/report/CriticRounds.jsx';
import { MemoryUsed } from '../src/components/report/MemoryUsed.jsx';
import { SourcesPanel } from '../src/components/report/SourcesPanel.jsx';
import Memory from '../src/pages/Memory.jsx';
import Research from '../src/pages/Research.jsx';
import { useRunStore } from '../src/store/runStore.js';
import { buildReferences } from '../src/utils/references.js';
import fixture from './fixtures/serverRun.json';
import {
  ev,
  FakeEventSource,
  jsonResponse,
  mockFetch,
  renderWithApp,
  sample,
} from './helpers/kit.jsx';

vi.mock('@xyflow/react', async () => (await import('./helpers/reactflowStub.jsx')).reactFlowStub);

const round = (extra = {}) => ({
  round: 1,
  taskId: 'critic-r1',
  gaps: [],
  conflicts: [],
  weakClaims: [],
  followUps: [],
  ...extra,
});

describe('CriticRounds', () => {
  const claimText = (id) => ({ c1: 'Naps help memory.' })[id] ?? id;

  it('shows what the Critic found and which extra research it asked for', () => {
    render(
      <CriticRounds
        claimText={claimText}
        rounds={[
          round({
            gaps: ['No data on children'],
            conflicts: [{ description: 'A disagrees with B', claimIds: [] }],
            weakClaims: [{ claimId: 'c1', reason: 'One source' }],
            followUps: [
              { id: 'r1-f1', agent: 'researcher', goal: 'Look for child data', status: 'done' },
              { id: 'r1-f2', agent: 'factChecker', goal: 'Re-check c1', status: 'failed' },
            ],
          }),
        ]}
      />,
    );

    const review = screen.getByRole('region', { name: /How the Critic challenged this/ });
    expect(review).toHaveTextContent('No data on children');
    expect(review).toHaveTextContent('A disagrees with B');
    expect(review).toHaveTextContent('“Naps help memory.” One source');
    expect(within(review).getByText('done')).toBeInTheDocument();
    expect(within(review).getByText('failed')).toBeInTheDocument();
  });

  it('says so when a round found nothing serious', () => {
    render(<CriticRounds claimText={claimText} rounds={[round()]} />);
    expect(screen.getByText('No serious issues found.')).toBeInTheDocument();
  });

  it('numbers every round, and shows nothing when there were none', () => {
    const { container, rerender } = render(
      <CriticRounds claimText={claimText} rounds={[round(), round({ round: 2 })]} />,
    );
    expect(screen.getAllByText(/^Round \d$/).map((n) => n.textContent)).toEqual([
      'Round 1',
      'Round 2',
    ]);
    rerender(<CriticRounds claimText={claimText} rounds={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('source score badges', () => {
  const show = (sources) =>
    render(<SourcesPanel references={buildReferences({ sources })} isActive={false} />);
  const badge = (score) =>
    sample.source(1, { score, credibility: 0.5, relevance: null, freshness: 0.4 });

  it('colors the score by how good it is', () => {
    show([badge(0.82)]);
    expect(screen.getByText('score 0.82').className).toMatch(/text-ok/);
  });

  it.each([
    [0.6, /text-accent/],
    [0.3, /text-warn/],
  ])('score %s uses the matching color', (score, tone) => {
    show([badge(score)]);
    expect(screen.getByText(`score ${score}`).className).toMatch(tone);
  });

  it('shows the parts of the score that exist', () => {
    show([badge(0.6)]);
    const item = document.getElementById('ref-1');
    expect(item).toHaveTextContent('Credibility 0.5 · Freshness 0.4');
    expect(item).not.toHaveTextContent('Relevance');
  });

  it('shows no badge for a source that has no score', () => {
    show([sample.source(1)]);
    expect(screen.queryByText(/^score/)).toBeNull();
  });
});

describe('MemoryUsed', () => {
  it('links to the earlier research that this run built on', () => {
    const memory = {
      id: 'm1',
      researchId: 'abc',
      query: 'How does sleep work?',
      summary: 'Sleep has stages.',
      score: 0.7,
    };
    renderWithApp(<MemoryUsed memories={[memory]} />);
    expect(screen.getByRole('heading', { name: 'Built on earlier research' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How does sleep work?' })).toHaveAttribute(
      'href',
      '/research/abc',
    );
    expect(screen.getByText('Sleep has stages.')).toBeInTheDocument();
  });

  it('shows nothing without memories', () => {
    const { container } = renderWithApp(<MemoryUsed memories={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Memory page', () => {
  const item = fixture.memory;
  let items;

  beforeEach(() => {
    items = [item];
  });

  it('lists what is remembered, with topics and a link to the research', async () => {
    mockFetch({ 'GET /memory': () => jsonResponse(items) });
    renderWithApp(<Memory />, { path: '/' });

    const row = await screen.findByRole('listitem');
    expect(row).toHaveTextContent('How does sleep work?');
    expect(row).toHaveTextContent('Sleep has several stages.');
    expect(within(row).getByText('sleep')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Open the research' })).toHaveAttribute(
      'href',
      `/research/${item.researchId}`,
    );
  });

  it('asks before forgetting, and can be cancelled', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch({
      'GET /memory': () => jsonResponse(items),
      'DELETE /memory/m1': () => {
        items = [];
        return jsonResponse(null, 204);
      },
    });
    renderWithApp(<Memory />, { path: '/' });

    await user.click(await screen.findByRole('button', { name: 'Forget' }));
    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Forget' }));
    await user.click(screen.getByRole('button', { name: 'Forget' }));
    expect(await screen.findByText('Nothing remembered yet')).toBeInTheDocument();
  });

  it('shows an error and an empty state', async () => {
    mockFetch({
      'GET /memory': jsonResponse({ error: { message: 'Database is not connected.' } }, 503),
    });
    renderWithApp(<Memory />, { path: '/' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Database is not connected.');
  });
});

describe('workspace with Phase 6 features', () => {
  const plan = ev(
    1,
    'plan:created',
    {
      tasks: [{ id: 't1', agent: 'researcher', goal: 'Find the evidence', dependsOn: [] }],
      memories: [
        {
          id: 'm1',
          researchId: 'old1',
          query: 'Earlier question',
          summary: 'Earlier finding.',
          score: 0.8,
        },
      ],
    },
    'planner',
  );

  beforeEach(() => {
    FakeEventSource.reset();
    vi.stubGlobal('EventSource', FakeEventSource);
    useRunStore.getState().reset(null);
  });

  const open = (saved) => {
    mockFetch({ 'GET /research/r1': () => jsonResponse(saved) });
    renderWithApp(<Research />, { route: '/research/r1', path: '/research/:id' });
    return () => FakeEventSource.last;
  };

  it('shows earlier research the run built on, as soon as the plan arrives', async () => {
    const stream = open({
      id: 'r1',
      query: 'Q?',
      status: 'planning',
      report: null,
      memoriesUsed: [],
      sources: [],
    });
    act(() => stream().emit(plan));

    expect(await screen.findByRole('link', { name: 'Earlier question' })).toHaveAttribute(
      'href',
      '/research/old1',
    );
  });

  it('shows the Critic at work in the status bar, the graph, and the activity feed', async () => {
    const user = userEvent.setup();
    const stream = open({
      id: 'r1',
      query: 'Q?',
      status: 'running',
      report: null,
      memoriesUsed: [],
      sources: [],
    });
    act(() => {
      stream().emit(plan);
      stream().emit(
        ev(2, 'task:done', { taskId: 't1', status: 'done', summary: 'x', claims: 1 }, 'researcher'),
      );
      stream().emit(ev(3, 'round:started', { round: 1 }, 'critic'));
      stream().emit(
        ev(
          4,
          'task:started',
          { taskId: 'critic-r1', goal: 'Challenge the conclusions', dependsOn: ['t1'], round: 1 },
          'critic',
        ),
      );
      stream().emit(
        ev(
          5,
          'critic:challenge',
          {
            taskId: 'critic-r1',
            round: 1,
            gaps: ['No data on children'],
            conflicts: [],
            weakClaims: [],
            followUps: [
              {
                id: 'r1-f1',
                agent: 'researcher',
                goal: 'Find data on children',
                status: 'pending',
              },
            ],
          },
          'critic',
        ),
      );
    });

    // Status bar: the Critic is working.
    const critic = (await screen.findAllByRole('listitem')).find((li) =>
      li.textContent.startsWith('Critic'),
    );
    expect(critic).toHaveTextContent('Working');

    // Activity feed: what the Critic asked for.
    expect(screen.getByText('Critic asked for 1 follow-up task(s)')).toBeInTheDocument();
    expect(screen.getByText('1 issue(s) raised · Find data on children')).toBeInTheDocument();

    // Graph: follow-up node hangs off the Critic with a dashed link.
    await user.click(screen.getByRole('tab', { name: 'Graph' }));
    expect(screen.getByTestId('node-r1-f1')).toHaveTextContent('Find data on children');
    expect(screen.getByTestId('edge-critic-r1->r1-f1').dataset.dashed).toBe('true');
    expect(screen.queryByLabelText('Replay position')).toBeNull();

    await user.click(screen.getByTestId('node-critic-r1'));
    expect(screen.getByLabelText('Step details')).toHaveTextContent('No data on children');
  });

  it('lets the reader replay a finished run in the graph', async () => {
    const user = userEvent.setup();
    const stream = open({
      id: 'r1',
      query: 'Q?',
      status: 'done',
      report: null,
      memoriesUsed: [],
      sources: [],
    });
    act(() => {
      stream().emit(plan);
      stream().emit(
        ev(2, 'task:started', { taskId: 't1', goal: 'Find the evidence' }, 'researcher'),
      );
      stream().emit(
        ev(3, 'task:done', { taskId: 't1', status: 'done', summary: 'x', claims: 1 }, 'researcher'),
      );
      stream().emit(
        ev(4, 'run:failed', {
          error: 'No evidence was gathered.',
          code: 'NO_EVIDENCE',
          cancelled: false,
        }),
      );
    });

    await user.click(await screen.findByRole('tab', { name: 'Graph' }));
    const slider = await screen.findByLabelText('Replay position');
    expect(slider).toHaveValue('4');
    expect(screen.getByText('4/4')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('node-t1')).toBeInTheDocument());
  });
});
