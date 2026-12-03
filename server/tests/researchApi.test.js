import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/AppError.js';

vi.mock('../src/services/research/researchService.js', () => ({
  researchService: {
    create: vi.fn(),
    get: vi.fn(),
    list: vi.fn(),
    rerun: vi.fn(),
    cancel: vi.fn(),
  },
}));

const { researchService } = await import('../src/services/research/researchService.js');
const { createApp } = await import('../src/app.js');
const app = createApp();

const ID = '507f1f77bcf86cd799439011';

const stored = () => ({
  research: {
    _id: ID,
    query: 'Q?',
    status: 'done',
    round: 1,
    plan: { tasks: [] },
    finalReport: { title: 'T' },
    error: null,
    usage: null,
    documentIds: [],
    createdAt: new Date('2026-11-25T00:00:00Z'),
    finishedAt: null,
  },
  tasks: [
    {
      key: 't1',
      agent: 'researcher',
      goal: 'a',
      dependsOn: [],
      status: 'done',
      round: 1,
      output: null,
    },
    {
      key: 't2',
      agent: 'analyst',
      goal: 'b',
      dependsOn: ['t1'],
      status: 'done',
      round: 1,
      output: null,
    },
    {
      key: 'verify',
      agent: 'factChecker',
      goal: 'c',
      dependsOn: ['t1', 't2'],
      status: 'done',
      round: 1,
    },
    {
      key: 'critic-r1',
      agent: 'critic',
      goal: 'Challenge',
      dependsOn: ['verify'],
      status: 'done',
      round: 1,
    },
    {
      key: 'r1-f1',
      agent: 'researcher',
      goal: 'Dig deeper',
      dependsOn: [],
      spawnedBy: 'critic-r1',
      status: 'done',
      round: 1,
    },
    {
      key: 'report',
      agent: 'summarizer',
      goal: 'd',
      dependsOn: ['critic-r1'],
      status: 'done',
      round: 1,
    },
  ],
  claims: [
    {
      key: 'c1',
      text: 'Fact',
      status: 'verified',
      confidence: 0.7,
      sourceIds: ['s1'],
      supportingTaskIds: ['t1'],
      evidence: { for: ['s1'], against: [] },
      criticNotes: [],
    },
  ],
  sources: [
    {
      key: 's1',
      url: 'https://a.com',
      title: 'A',
      domain: 'a.com',
      publishedAt: new Date('2025-01-01'),
      snippet: 'x',
      score: null,
    },
  ],
});

beforeEach(() => vi.clearAllMocks());

describe('POST /research', () => {
  it('starts a run and answers 202 with the id', async () => {
    researchService.create.mockResolvedValue({ id: ID });
    const res = await request(app)
      .post('/api/v1/research')
      .send({ query: '  Does sleep help memory?  ' });

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ id: ID });
    expect(researchService.create).toHaveBeenCalledWith({ query: 'Does sleep help memory?' });
  });

  it('passes document ids through', async () => {
    researchService.create.mockResolvedValue({ id: ID });
    await request(app)
      .post('/api/v1/research')
      .send({ query: 'Question here', documentIds: [ID] });
    expect(researchService.create).toHaveBeenCalledWith({
      query: 'Question here',
      documentIds: [ID],
    });
  });

  it.each([
    ['too short', { query: 'hi' }],
    ['missing', {}],
    ['too long', { query: 'x'.repeat(1001) }],
    ['bad document id', { query: 'A fine question', documentIds: ['nope'] }],
  ])('rejects a query that is %s', async (_name, body) => {
    const res = await request(app).post('/api/v1/research').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(researchService.create).not.toHaveBeenCalled();
  });

  it('passes service errors through', async () => {
    researchService.create.mockRejectedValue(
      new AppError('Too many research runs are in progress. Try again soon.', 429, {
        code: 'TOO_MANY_RUNS',
      }),
    );
    const res = await request(app).post('/api/v1/research').send({ query: 'A fine question' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('TOO_MANY_RUNS');
  });
});

describe('GET /research', () => {
  it('lists history with a default limit and short views', async () => {
    researchService.list.mockResolvedValue([
      {
        _id: ID,
        query: 'Q?',
        status: 'done',
        round: 1,
        createdAt: new Date('2026-11-25'),
        finalReport: { title: 'T' },
      },
    ]);
    const res = await request(app).get('/api/v1/research');

    expect(researchService.list).toHaveBeenCalledWith({ limit: 20 });
    expect(res.body).toEqual([
      {
        id: ID,
        query: 'Q?',
        status: 'done',
        round: 1,
        title: 'T',
        createdAt: '2026-11-25T00:00:00.000Z',
        finishedAt: null,
      },
    ]);
  });

  it('accepts a limit and rejects a bad one', async () => {
    researchService.list.mockResolvedValue([]);
    await request(app).get('/api/v1/research?limit=5');
    expect(researchService.list).toHaveBeenCalledWith({ limit: 5 });
    expect((await request(app).get('/api/v1/research?limit=500')).status).toBe(400);
  });
});

describe('GET /research/:id', () => {
  it('returns the full run in a clean shape', async () => {
    researchService.get.mockResolvedValue(stored());
    const res = await request(app).get(`/api/v1/research/${ID}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: ID,
      query: 'Q?',
      status: 'done',
      report: { title: 'T' },
    });
    expect(res.body.tasks[1]).toMatchObject({ id: 't2', dependsOn: ['t1'] });
    expect(res.body.claims[0]).toEqual({
      id: 'c1',
      text: 'Fact',
      status: 'verified',
      confidence: 0.7,
      sourceIds: ['s1'],
      taskIds: ['t1'],
      evidence: { for: ['s1'], against: [] },
      notes: [],
    });
    expect(res.body.sources[0]).toMatchObject({
      id: 's1',
      publishedAt: '2025-01-01T00:00:00.000Z',
    });
    expect(res.body).not.toHaveProperty('_id');
  });

  it('returns 404 and 400', async () => {
    researchService.get.mockRejectedValue(
      new AppError('Research not found', 404, { code: 'NOT_FOUND' }),
    );
    expect((await request(app).get(`/api/v1/research/${ID}`)).status).toBe(404);
    expect((await request(app).get('/api/v1/research/not-an-id')).status).toBe(400);
  });
});

describe('graph, rerun, cancel', () => {
  it('returns nodes and edges from the real dependencies, with follow-ups linked to their Critic', async () => {
    researchService.get.mockResolvedValue(stored());
    const res = await request(app).get(`/api/v1/research/${ID}/graph`);

    expect(res.body.nodes.map((n) => n.id)).toEqual([
      't1',
      't2',
      'verify',
      'critic-r1',
      'r1-f1',
      'report',
    ]);
    expect(res.body.edges).toEqual([
      { from: 't1', to: 't2', kind: 'dependency' },
      { from: 't1', to: 'verify', kind: 'dependency' },
      { from: 't2', to: 'verify', kind: 'dependency' },
      { from: 'verify', to: 'critic-r1', kind: 'dependency' },
      { from: 'critic-r1', to: 'r1-f1', kind: 'followup' },
      { from: 'critic-r1', to: 'report', kind: 'dependency' },
    ]);
  });

  it('reruns as a new run', async () => {
    researchService.rerun.mockResolvedValue({ id: 'b'.repeat(24) });
    const res = await request(app).post(`/api/v1/research/${ID}/rerun`);
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ id: 'b'.repeat(24) });
    expect(researchService.rerun).toHaveBeenCalledWith(ID);
  });

  it('cancels, or reports a conflict', async () => {
    researchService.cancel.mockResolvedValueOnce({ id: ID, status: 'cancelling' });
    const ok = await request(app).post(`/api/v1/research/${ID}/cancel`);
    expect(ok.status).toBe(202);

    researchService.cancel.mockRejectedValueOnce(
      new AppError('This run is not active', 409, { code: 'NOT_ACTIVE' }),
    );
    expect((await request(app).post(`/api/v1/research/${ID}/cancel`)).status).toBe(409);
  });
});
