import { act, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FinalReport } from '../src/components/report/FinalReport.jsx';
import { SourcesPanel } from '../src/components/report/SourcesPanel.jsx';
import History from '../src/pages/History.jsx';
import Research from '../src/pages/Research.jsx';
import { useRunStore } from '../src/store/runStore.js';
import { buildReferences } from '../src/utils/references.js';
import { buildGraph } from '../src/utils/graph.js';
import fixture from './fixtures/serverRun.json';
import { ev, FakeEventSource, jsonResponse, mockFetch, renderWithApp } from './helpers/kit.jsx';

// tests/fixtures/serverRun.json was produced by the server's own code (buildReport, researchView),
// so these tests fail if the server and client stop agreeing on the data shape.
const { run, summary, graph } = fixture;

beforeEach(() => {
  FakeEventSource.reset();
  vi.stubGlobal('EventSource', FakeEventSource);
  useRunStore.getState().reset(null);
});

describe('real server report', () => {
  const references = buildReferences({ answer: run.report.answer, sources: run.report.sources });

  it('renders with numbered citations in order of first use', () => {
    render(<FinalReport report={run.report} references={references} />);
    const answer = screen.getByLabelText('Answer');

    expect(answer).not.toHaveTextContent('[s');
    // The answer cites s3, s1, s2, s4 in that order.
    expect(
      within(answer).getByRole('button', { name: 'Source 1: Sleep consolidates memory' }),
    ).toBeInTheDocument();
    expect(
      within(answer).getByRole('button', { name: 'Source 2: Sleep and memory' }),
    ).toBeInTheDocument();
    expect(within(answer).getByRole('button', { name: 'Source 3: Why I nap' })).toBeInTheDocument();
    expect(
      within(answer).getByRole('button', { name: 'Source 4: my-notes.pdf' }),
    ).toBeInTheDocument();
  });

  it('shows each claim in the group the server gave it', () => {
    render(<FinalReport report={run.report} references={references} />);

    expect(
      within(screen.getByRole('region', { name: /Verified/ })).getByText(
        'Sleep consolidates memory.',
      ),
    ).toBeInTheDocument();
    const disputed = screen.getByRole('region', { name: /Sources disagree/ });
    expect(within(disputed).getByText('The effect is large.')).toBeInTheDocument();
    expect(within(disputed).getByRole('button', { name: /nature\.com/ })).toBeInTheDocument();
    const uncertain = screen.getByRole('region', { name: /Uncertain/ });
    expect(within(uncertain).getByText('Naps help memory.')).toBeInTheDocument();
    expect(within(uncertain).getByText('Critic: Blog source only')).toBeInTheDocument();
  });

  it('shows the Critic rounds the server saved, with the claim text for a weak claim', () => {
    render(<FinalReport report={run.report} references={references} />);
    const review = screen.getByRole('region', { name: /How the Critic challenged this/ });

    expect(review).toHaveTextContent('Round 1');
    expect(review).toHaveTextContent('Naps rest on a blog post');
    expect(review).toHaveTextContent('The size of the effect is disputed');
    expect(review).toHaveTextContent('“Naps help memory.” Blog source only');
    expect(review).toHaveTextContent('Find peer-reviewed evidence on naps');
    expect(within(review).getByText('done')).toBeInTheDocument();
    expect(review).toHaveTextContent('Round 2');
    expect(review).toHaveTextContent('No serious issues found.');
  });

  it('lists web sources as links, uploaded documents as plain text, with their scores', () => {
    render(<SourcesPanel references={references} isActive={false} />);
    expect(screen.getAllByRole('link')).toHaveLength(3);
    expect(screen.getByText('my-notes.pdf').tagName).toBe('SPAN');

    const cdc = document.getElementById('ref-2');
    expect(cdc).toHaveTextContent('score 0.9');
    expect(cdc).toHaveTextContent('Credibility 0.95');
    expect(cdc).toHaveTextContent('Relevance 0.8');
    const blog = document.getElementById('ref-3');
    expect(blog).toHaveTextContent('score 0.43');
    expect(blog).toHaveTextContent('Credibility 0.25');
    // An uploaded document has no date, so there is no freshness part.
    expect(document.getElementById('ref-4')).not.toHaveTextContent('Freshness');
  });
});

describe('real server data in the app', () => {
  it('opens a saved run with the API shape', async () => {
    mockFetch({ [`GET /research/${run.id}`]: () => jsonResponse(run) });
    renderWithApp(<Research />, { route: `/research/${run.id}`, path: '/research/:id' });

    act(() => {
      FakeEventSource.last.emit(ev(1, 'report:ready', { title: run.report.title }, 'summarizer'));
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Sleep and memory' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Does sleep help memory?');
  });

  it('lists a history item with the API shape', async () => {
    mockFetch({ 'GET /research': [summary] });
    renderWithApp(<History />, { path: '/' });

    const row = await screen.findByRole('link');
    expect(row).toHaveAttribute('href', `/research/${run.id}`);
    expect(row).toHaveTextContent('Sleep and memory');
    expect(row).toHaveTextContent('Done');
  });

  it('gives a graph the client can draw: it matches the dependency and follow-up links the server reports', () => {
    expect(graph.nodes[0]).toEqual({
      id: 't1',
      agent: 'researcher',
      goal: 'Find evidence',
      status: 'done',
      round: 1,
    });

    const built = buildGraph({ tasks: run.tasks, planned: true });
    const key = (e) => `${e.from}->${e.to}${e.kind === 'followup' ? ' (dashed)' : ''}`;
    // The client adds the planner's links itself; everything else must equal the server's edges.
    expect(
      built.edges
        .filter((e) => e.from !== 'plan')
        .map(key)
        .sort(),
    ).toEqual(graph.edges.map(key).sort());
    expect(graph.edges).toContainEqual({ from: 'critic-r1', to: 'r1-f1', kind: 'followup' });
  });
});
