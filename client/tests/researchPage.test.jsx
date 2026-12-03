import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Research from '../src/pages/Research.jsx';
import { useRunStore } from '../src/store/runStore.js';
import {
  ev,
  FakeEventSource,
  jsonResponse,
  mockFetch,
  renderWithApp,
  sampleReport,
} from './helpers/kit.jsx';

const run = (overrides = {}) => ({
  id: 'r1',
  query: 'Does sleep help memory?',
  status: 'running',
  report: null,
  error: null,
  usage: null,
  claims: [],
  sources: [],
  ...overrides,
});

const plan = ev(
  1,
  'plan:created',
  {
    tasks: [
      { id: 't1', agent: 'researcher', goal: 'Find the evidence', dependsOn: [] },
      { id: 't2', agent: 'analyst', goal: 'Compare the studies', dependsOn: ['t1'] },
    ],
  },
  'planner',
);

const open = (routes) => {
  const fetchMock = mockFetch(routes);
  const view = renderWithApp(<Research />, { route: '/research/r1', path: '/research/:id' });
  return { ...view, fetchMock, stream: () => FakeEventSource.last };
};

beforeEach(() => {
  FakeEventSource.reset();
  vi.stubGlobal('EventSource', FakeEventSource);
  useRunStore.getState().reset(null);
});

describe('research workspace', () => {
  it('shows a run live, then the report and its sources when it finishes', async () => {
    let saved = run({ status: 'planning' });
    const { stream } = open({ 'GET /research/r1': () => jsonResponse(saved) });

    // The question and a "planning" state appear first.
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Does sleep help memory?' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Planning')).toBeInTheDocument();

    act(() => {
      stream().onopen();
      stream().emit(plan);
      stream().emit(
        ev(2, 'task:started', { taskId: 't1', goal: 'Find the evidence' }, 'researcher'),
      );
      stream().emit(
        ev(
          3,
          'tool:called',
          { taskId: 't1', tool: 'webSearch', input: { query: 'sleep memory' } },
          'researcher',
        ),
      );
    });

    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('0 of 2 tasks')).toBeInTheDocument();
    expect(screen.getAllByText('Find the evidence').length).toBeGreaterThan(0);
    // The activity tab is open while there is no report, and shows the tool call.
    expect(screen.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('sleep memory')).toBeInTheDocument();
    expect(screen.getByText('Sources appear as the run finishes.')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Report' }));
    expect(screen.getByText('Your report is on its way')).toBeInTheDocument();

    // The run finishes: the saved run now has a report.
    saved = run({ status: 'done', report: sampleReport() });
    act(() => stream().emit(ev(4, 'report:ready', { title: 'Sleep and memory' }, 'summarizer')));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Sleep and memory' }),
    ).toBeInTheDocument();
    const header = screen.getByRole('heading', { level: 1 }).closest('header');
    expect(within(header).getByText('Done')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();

    const sources = screen.getByRole('heading', { name: 'Sources' }).closest('div').parentElement;
    expect(within(sources).getAllByRole('link')).toHaveLength(4);
    expect(
      within(screen.getByLabelText('Answer')).getByRole('button', { name: 'Source 1: Source 3' }),
    ).toBeInTheDocument();
  });

  it('opens a finished run by replaying its events', async () => {
    const { stream } = open({
      'GET /research/r1': () => jsonResponse(run({ status: 'done', report: sampleReport() })),
    });

    act(() => {
      stream().emit(plan);
      stream().emit(
        ev(2, 'task:done', { taskId: 't1', status: 'done', summary: 'x', claims: 1 }, 'researcher'),
      );
      stream().emit(
        ev(3, 'task:done', { taskId: 't2', status: 'done', summary: 'y', claims: 1 }, 'analyst'),
      );
      stream().emit(ev(4, 'report:ready', { title: 'Sleep and memory' }, 'summarizer'));
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Sleep and memory' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Report' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('2 of 2 tasks')).toBeInTheDocument();
  });

  it('lets the reader choose a tab, and keeps the choice', async () => {
    const user = userEvent.setup();
    const { stream } = open({
      'GET /research/r1': () => jsonResponse(run({ status: 'done', report: sampleReport() })),
    });
    act(() => stream().emit(plan));

    await screen.findByRole('heading', { level: 2, name: 'Sleep and memory' });
    await user.click(screen.getByRole('tab', { name: 'Activity' }));
    expect(screen.getByText('Plan ready: 2 task(s)')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Sleep and memory' })).toBeNull();
  });

  it('cancels an active run', async () => {
    const user = userEvent.setup();
    const { fetchMock, stream } = open({
      'GET /research/r1': () => jsonResponse(run()),
      'POST /research/r1/cancel': { id: 'r1', status: 'cancelling' },
    });
    act(() => stream().emit(plan));

    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => url.endsWith('/research/r1/cancel') && init.method === 'POST',
        ),
      ).toBe(true),
    );
  });

  it('shows why a run failed and offers to run it again', async () => {
    const user = userEvent.setup();
    const { stream } = open({
      'GET /research/r1': () => jsonResponse(run({ status: 'failed' })),
      'POST /research/r1/rerun': { id: 'r2' },
      'GET /research/r2': () => jsonResponse(run({ id: 'r2' })),
    });

    act(() => {
      stream().emit(plan);
      stream().emit(
        ev(2, 'run:failed', {
          error: 'No evidence was gathered.',
          code: 'NO_EVIDENCE',
          cancelled: false,
        }),
      );
    });

    await user.click(await screen.findByRole('tab', { name: 'Report' }));
    expect(screen.getByText('This run did not finish')).toBeInTheDocument();
    expect(screen.getAllByText('No evidence was gathered.').length).toBeGreaterThan(0);
    expect(screen.getByText('Failed')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Run again' })[0]);
    // The new run opens: its own stream starts.
    await waitFor(() => expect(FakeEventSource.last.url).toMatch(/\/research\/r2\/stream$/));
  });

  it('says so when a run was cancelled', async () => {
    const user = userEvent.setup();
    const { stream } = open({
      'GET /research/r1': () => jsonResponse(run({ status: 'cancelled' })),
    });
    act(() =>
      stream().emit(
        ev(1, 'run:failed', { error: 'Cancelled by the user', code: 'CANCELLED', cancelled: true }),
      ),
    );

    await user.click(await screen.findByRole('tab', { name: 'Report' }));
    expect(screen.getByText('This run was cancelled')).toBeInTheDocument();
    expect(screen.getAllByText('Cancelled').length).toBeGreaterThan(0);
  });

  it('warns while the live stream is reconnecting', async () => {
    const { stream } = open({ 'GET /research/r1': () => jsonResponse(run()) });
    act(() => stream().onerror());
    expect(await screen.findByText('Reconnecting to the live stream…')).toBeInTheDocument();
  });

  it('explains when the run does not exist', async () => {
    open({
      'GET /research/r1': () => jsonResponse({ error: { message: 'Research not found' } }, 404),
    });
    expect(await screen.findByText('We could not find this research')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Start a new one/ })).toHaveAttribute('href', '/');
  });

  it('shows a server problem instead of an empty page', async () => {
    open({
      'GET /research/r1': () =>
        jsonResponse({ error: { message: 'Database is not connected.' } }, 503),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Database is not connected.');
  });
});
