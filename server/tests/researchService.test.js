import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createResearchService } from '../src/services/research/researchService.js';
import { AppError } from '../src/utils/AppError.js';
import { createFakeRepo, RESEARCH_ID } from './helpers/orchestratorKit.js';

const docs = [
  { _id: 'a'.repeat(24), name: 'one.pdf' },
  { _id: 'b'.repeat(24), name: 'two.txt' },
];

let repo;
let orchestrator;
let service;
let assertDb;

beforeEach(() => {
  repo = createFakeRepo();
  orchestrator = { hasCapacity: vi.fn(() => true), start: vi.fn(), cancel: vi.fn(() => false) };
  assertDb = vi.fn();
  service = createResearchService({
    repo,
    orchestrator,
    documentService: { list: vi.fn(async () => docs) },
    assertDb,
  });
});

describe('create', () => {
  it('saves the run, starts it in the background, and returns its id', async () => {
    const result = await service.create({ query: 'Why is the sky blue?' });

    expect(result).toEqual({ id: RESEARCH_ID });
    expect(repo.createResearch).toHaveBeenCalledWith({
      query: 'Why is the sky blue?',
      documentIds: docs.map((d) => d._id),
    });
    expect(orchestrator.start).toHaveBeenCalledWith({
      id: RESEARCH_ID,
      query: 'Why is the sky blue?',
      documents: [
        { id: 'a'.repeat(24), name: 'one.pdf' },
        { id: 'b'.repeat(24), name: 'two.txt' },
      ],
    });
  });

  it('uses only the chosen documents and ignores unknown ids', async () => {
    await service.create({ query: 'q', documentIds: ['b'.repeat(24), 'c'.repeat(24)] });
    expect(orchestrator.start.mock.calls[0][0].documents).toEqual([
      { id: 'b'.repeat(24), name: 'two.txt' },
    ]);
  });

  it('refuses before saving anything when too many runs are active', async () => {
    orchestrator.hasCapacity.mockReturnValue(false);
    await expect(service.create({ query: 'q' })).rejects.toMatchObject({
      statusCode: 429,
      code: 'TOO_MANY_RUNS',
    });
    expect(repo.createResearch).not.toHaveBeenCalled();
  });

  it('needs a database', async () => {
    assertDb.mockImplementation(() => {
      throw new AppError('Database is not connected', 503, { code: 'DB_UNAVAILABLE' });
    });
    await expect(service.create({ query: 'q' })).rejects.toMatchObject({ statusCode: 503 });
    expect(orchestrator.start).not.toHaveBeenCalled();
  });
});

describe('get, list, rerun, cancel', () => {
  it('returns a run, or 404', async () => {
    expect(await service.get(RESEARCH_ID)).toHaveProperty('research');
    repo.getResearch.mockResolvedValueOnce(null);
    await expect(service.get(RESEARCH_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('lists with a limit', async () => {
    await service.list({ limit: 5 });
    expect(repo.listResearch).toHaveBeenCalledWith({ limit: 5 });
  });

  it('runs the same question again as a new run', async () => {
    repo.state.research = { query: 'Original question?', documentIds: ['b'.repeat(24)] };
    await service.rerun(RESEARCH_ID);

    expect(repo.createResearch).toHaveBeenCalledWith({
      query: 'Original question?',
      documentIds: ['b'.repeat(24)],
    });
    expect(orchestrator.start).toHaveBeenCalledTimes(1);
  });

  it('cancels an active run', async () => {
    orchestrator.cancel.mockReturnValue(true);
    expect(await service.cancel(RESEARCH_ID)).toEqual({ id: RESEARCH_ID, status: 'cancelling' });
  });

  it('says 404 for an unknown run and 409 for one that is not active', async () => {
    repo.findResearch.mockResolvedValueOnce(null);
    await expect(service.cancel(RESEARCH_ID)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.cancel(RESEARCH_ID)).rejects.toMatchObject({
      statusCode: 409,
      code: 'NOT_ACTIVE',
    });
  });
});
