import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button, EmptyState, ErrorState, Toaster } from '../src/components/ui';
import { RouteError } from '../src/components/layout/RouteError.jsx';
import Documents from '../src/pages/Documents.jsx';
import History from '../src/pages/History.jsx';
import Home from '../src/pages/Home.jsx';
import Memory from '../src/pages/Memory.jsx';
import { toast, useToastStore } from '../src/store/toastStore.js';
import { EXAMPLE_QUERIES, findExample } from '../src/utils/query.js';
import { describeRouteError } from '../src/utils/routeError.js';
import { jsonResponse, mockFetch, renderWithApp } from './helpers/kit.jsx';

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal()),
  useRouteError: vi.fn(() => new Error('boom')),
}));

describe('toast store', () => {
  it('keeps the newest three and ignores a repeated message', () => {
    ['a', 'b', 'c', 'd'].forEach((message) => toast.info(message));
    toast.info('d');
    const messages = useToastStore.getState().toasts.map((t) => t.message);
    expect(messages).toEqual(['b', 'c', 'd']);
  });

  it('dismisses one toast', () => {
    const id = toast.success('Saved');
    toast.error('Nope');
    useToastStore.getState().dismiss(id);
    expect(useToastStore.getState().toasts.map((t) => t.message)).toEqual(['Nope']);
  });
});

describe('Toaster', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('uses alert for errors and status for the rest', () => {
    render(<Toaster />);
    act(() => {
      toast.error('Upload failed');
      toast.success('Saved');
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Upload failed');
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  it('removes a toast after its time, errors later than the rest', () => {
    render(<Toaster />);
    act(() => {
      toast.success('Saved');
      toast.error('Broke');
    });
    act(() => vi.advanceTimersByTime(4100));
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    expect(screen.getByText('Broke')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByText('Broke')).not.toBeInTheDocument();
  });

  it('can be dismissed by hand', async () => {
    vi.useRealTimers();
    render(<Toaster />);
    act(() => {
      toast.info('Hello');
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Dismiss message' }));
    expect(screen.queryByText('Hello')).not.toBeInTheDocument();
  });
});

describe('EmptyState and ErrorState', () => {
  it('shows a title, a description and an action', () => {
    render(
      <EmptyState title="Nothing here" description="Add one." action={<Button>Add</Button>} />,
    );
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });

  it('offers a retry', async () => {
    const onRetry = vi.fn();
    render(<ErrorState error={new Error('Down')} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Down');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('explains a network failure', () => {
    const error = Object.assign(new Error('Cannot reach the server'), { code: 'NETWORK' });
    render(<ErrorState error={error} />);
    expect(screen.getByText(/wake up/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('RouteError', () => {
  it('explains a stale page after a deploy', () => {
    expect(describeRouteError(new Error('Failed to fetch dynamically imported module'))).toMatch(
      /updated/,
    );
    expect(describeRouteError(new Error('x'))).toMatch(/went wrong/);
    expect(describeRouteError(undefined)).toMatch(/went wrong/);
  });

  it('offers reload and a way home', () => {
    render(
      <MemoryRouter>
        <RouteError />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
  });
});

describe('demo questions', () => {
  it('has the three demo questions, one that needs a document', () => {
    expect(EXAMPLE_QUERIES).toHaveLength(3);
    expect(EXAMPLE_QUERIES.filter((e) => e.needsDocument)).toHaveLength(1);
    expect(findExample(EXAMPLE_QUERIES[2].query).needsDocument).toBe(true);
    expect(findExample('something else')).toBeUndefined();
  });

  it('every question fits the query limits', () => {
    EXAMPLE_QUERIES.forEach(({ query }) => {
      expect(query.length).toBeGreaterThan(5);
      expect(query.length).toBeLessThanOrEqual(1000);
    });
  });
});

describe('Home hints', () => {
  it('tells the reader that the document example needs a document', async () => {
    mockFetch({ 'GET /health': { status: 'ok' }, 'GET /documents': [] });
    renderWithApp(<Home />, { path: '/' });
    await userEvent.setup().click(screen.getByRole('button', { name: /Uses your document/ }));
    expect(await screen.findByRole('status')).toHaveTextContent(/Upload one/);
  });

  it('stays quiet when a document is already uploaded', async () => {
    mockFetch({ 'GET /health': { status: 'ok' }, 'GET /documents': [{ id: 'a', name: 'a.md' }] });
    renderWithApp(<Home />, { path: '/' });
    await screen.findByText(/1 uploaded document will be searched/);
    await userEvent.setup().click(screen.getByRole('button', { name: /Uses your document/ }));
    expect(screen.queryByText(/Upload one/)).not.toBeInTheDocument();
  });
});

describe('read-only demo', () => {
  it('points the reader to saved runs', async () => {
    mockFetch({ 'GET /health': { status: 'ok', readOnly: true }, 'GET /documents': [] });
    renderWithApp(<Home />, { path: '/' });
    expect(await screen.findByText(/read-only demo/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'History' })).toHaveAttribute('href', '/history');
  });

  it('shows nothing extra on a normal server', async () => {
    mockFetch({ 'GET /health': { status: 'ok', readOnly: false }, 'GET /documents': [] });
    renderWithApp(<Home />, { path: '/' });
    await screen.findByText('Connected');
    expect(screen.queryByText(/read-only demo/)).not.toBeInTheDocument();
  });
});

describe('page feedback', () => {
  it('lets the reader retry a failed history load', async () => {
    let calls = 0;
    mockFetch({
      'GET /research': () => {
        calls += 1;
        return calls === 1
          ? jsonResponse({ error: { message: 'Database is not connected.' } }, 503)
          : jsonResponse([]);
      },
    });
    renderWithApp(<History />, { path: '/' });
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No research yet')).toBeInTheDocument();
  });

  it('confirms an upload with a toast', async () => {
    mockFetch({
      'GET /documents': [],
      'POST /documents': jsonResponse({ id: 'd2', name: 'notes.txt' }, 201),
    });
    renderWithApp(<Documents />, { path: '/' });
    await screen.findByText('No documents yet.');
    await userEvent
      .setup()
      .upload(screen.getByLabelText('Choose a document to upload'), new File(['x'], 'notes.txt'));
    expect(await screen.findByRole('status')).toHaveTextContent('Added notes.txt');
  });

  it('confirms forgetting a memory and shows a failure as an alert', async () => {
    const user = userEvent.setup();
    const memory = {
      id: 'm1',
      query: 'Q',
      summary: 'S',
      topics: [],
      researchId: 'r1',
      createdAt: new Date().toISOString(),
    };
    let fail = false;
    mockFetch({
      'GET /memory': [memory],
      'DELETE /memory/m1': () =>
        fail
          ? jsonResponse({ error: { message: 'Could not forget' } }, 500)
          : jsonResponse(null, 204),
    });
    renderWithApp(<Memory />, { path: '/' });

    fail = true;
    await user.click(await screen.findByRole('button', { name: 'Forget' }));
    await user.click(within(screen.getByRole('listitem')).getByRole('button', { name: 'Forget' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not forget');
  });
});
