import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import Documents from '../src/pages/Documents.jsx';
import History from '../src/pages/History.jsx';
import Home from '../src/pages/Home.jsx';
import { jsonResponse, mockFetch, renderWithApp } from './helpers/kit.jsx';

const bodyOf = (fetchMock, method, suffix) => {
  const call = fetchMock.mock.calls.find(
    ([url, init]) => url.endsWith(suffix) && init?.method === method,
  );
  return call?.[1]?.body;
};

describe('Home', () => {
  const routes = (extra = {}) => ({
    'GET /health': { status: 'ok' },
    'GET /documents': [],
    ...extra,
  });

  it('starts a run and opens it', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(routes({ 'POST /research': { id: 'r9' } }));
    renderWithApp(<Home />, { path: '/' });

    await user.type(screen.getByLabelText('Your question'), 'Does sleep help memory?');
    await user.click(screen.getByRole('button', { name: 'Research' }));

    expect(await screen.findByText('Run page')).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/research'))).toEqual({
      query: 'Does sleep help memory?',
    });
  });

  it('fills the box from an example without starting anything', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(routes());
    renderWithApp(<Home />, { path: '/' });

    await user.click(screen.getByRole('button', { name: /Needs a calculation/ }));
    expect(screen.getByLabelText('Your question').value).toMatch(/invest 5,000/);
    expect(bodyOf(fetchMock, 'POST', '/research')).toBeUndefined();
  });

  it('shows the server error and keeps the question', async () => {
    const user = userEvent.setup();
    mockFetch(
      routes({
        'POST /research': jsonResponse({ error: { message: 'Database is not connected.' } }, 503),
      }),
    );
    renderWithApp(<Home />, { path: '/' });

    await user.type(screen.getByLabelText('Your question'), 'Does sleep help memory?');
    await user.click(screen.getByRole('button', { name: 'Research' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Database is not connected.');
    expect(screen.getByLabelText('Your question')).toHaveValue('Does sleep help memory?');
  });

  it('tells the reader how many documents will be searched', async () => {
    mockFetch(
      routes({
        'GET /documents': [
          { id: 'a', name: 'a.pdf' },
          { id: 'b', name: 'b.txt' },
        ],
      }),
    );
    renderWithApp(<Home />, { path: '/' });
    expect(await screen.findByText(/2 uploaded documents will be searched/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage' })).toHaveAttribute('href', '/documents');
  });

  it('shows whether the server is reachable', async () => {
    mockFetch(routes());
    renderWithApp(<Home />, { path: '/' });
    expect(await screen.findByText('Connected')).toBeInTheDocument();
  });
});

describe('History', () => {
  it('lists past runs with title, question, status and link', async () => {
    mockFetch({
      'GET /research': [
        {
          id: 'r1',
          query: 'Does sleep help memory?',
          title: 'Sleep and memory',
          status: 'done',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'r2',
          query: 'Second question here',
          title: null,
          status: 'failed',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'r3',
          query: 'Third question here',
          title: null,
          status: 'planning',
          createdAt: new Date().toISOString(),
        },
      ],
    });
    renderWithApp(<History />, { path: '/' });

    const rows = await screen.findAllByRole('link');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveAttribute('href', '/research/r1');
    expect(within(rows[0]).getByText('Sleep and memory')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Does sleep help memory?')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Done')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Second question here')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Failed')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Running')).toBeInTheDocument();
  });

  it('shows a loading state, then an empty state with a way forward', async () => {
    mockFetch({ 'GET /research': [] });
    renderWithApp(<History />, { path: '/' });
    expect(screen.getByLabelText('Loading history')).toBeInTheDocument();
    expect(await screen.findByText('No research yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ask something' })).toHaveAttribute('href', '/');
  });

  it('shows an error', async () => {
    mockFetch({
      'GET /research': jsonResponse({ error: { message: 'Database is not connected.' } }, 503),
    });
    renderWithApp(<History />, { path: '/' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Database is not connected.');
  });
});

describe('Documents', () => {
  const doc = {
    id: 'd1',
    name: 'paper.pdf',
    size: 2048,
    chunkCount: 12,
    uploadedAt: new Date().toISOString(),
  };
  let docs;

  beforeEach(() => {
    docs = [doc];
  });

  it('lists documents with size and passage count', async () => {
    mockFetch({ 'GET /documents': () => jsonResponse(docs) });
    renderWithApp(<Documents />, { path: '/' });
    const row = await screen.findByRole('listitem');
    expect(row).toHaveTextContent('paper.pdf');
    expect(row).toHaveTextContent('2.0 KB · 12 passages');
  });

  it('uploads a file as form data and refreshes the list', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch({
      'GET /documents': () => jsonResponse(docs),
      'POST /documents': () => {
        docs = [...docs, { ...doc, id: 'd2', name: 'notes.txt' }];
        return jsonResponse(docs.at(-1), 201);
      },
    });
    renderWithApp(<Documents />, { path: '/' });
    await screen.findByText('paper.pdf');

    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await user.upload(screen.getByLabelText('Choose a document to upload'), file);

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    const body = bodyOf(fetchMock, 'POST', '/documents');
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('file').name).toBe('notes.txt');
  });

  it('shows why an upload was refused', async () => {
    const user = userEvent.setup();
    mockFetch({
      'GET /documents': () => jsonResponse(docs),
      'POST /documents': jsonResponse(
        { error: { message: 'Only .pdf, .txt, .md files are supported' } },
        415,
      ),
    });
    renderWithApp(<Documents />, { path: '/' });
    await screen.findByText('paper.pdf');

    await user.upload(
      screen.getByLabelText('Choose a document to upload'),
      new File(['x'], 'a.pdf'),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only .pdf, .txt, .md files are supported',
    );
  });

  it('asks before removing a document, and can be cancelled', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch({
      'GET /documents': () => jsonResponse(docs),
      'DELETE /documents/d1': () => {
        docs = [];
        return jsonResponse(null, 204);
      },
    });
    renderWithApp(<Documents />, { path: '/' });

    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.getByText('No documents yet.')).toBeInTheDocument());
  });
});
