import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/AppError.js';

vi.mock('../src/services/memory/memoryService.js', () => ({
  memoryService: { list: vi.fn(), remove: vi.fn(), recall: vi.fn(), remember: vi.fn() },
}));

const { memoryService } = await import('../src/services/memory/memoryService.js');
const { createApp } = await import('../src/app.js');
const app = createApp();

const ID = '507f1f77bcf86cd799439011';

beforeEach(() => vi.clearAllMocks());

describe('/memory', () => {
  it('lists memories in a clean shape', async () => {
    memoryService.list.mockResolvedValue([
      {
        _id: ID,
        researchId: 'a'.repeat(24),
        query: 'Q?',
        summary: 'S.',
        topics: ['t'],
        createdAt: new Date('2026-11-25'),
        embedding: [1],
      },
    ]);
    const res = await request(app).get('/api/v1/memory');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: ID,
        researchId: 'a'.repeat(24),
        query: 'Q?',
        summary: 'S.',
        topics: ['t'],
        createdAt: '2026-11-25T00:00:00.000Z',
      },
    ]);
  });

  it('deletes a memory, passes 404, and checks the id', async () => {
    memoryService.remove.mockResolvedValueOnce();
    expect((await request(app).delete(`/api/v1/memory/${ID}`)).status).toBe(204);
    expect(memoryService.remove).toHaveBeenCalledWith(ID);

    memoryService.remove.mockRejectedValueOnce(
      new AppError('Memory not found', 404, { code: 'NOT_FOUND' }),
    );
    expect((await request(app).delete(`/api/v1/memory/${ID}`)).status).toBe(404);
    expect((await request(app).delete('/api/v1/memory/nope')).status).toBe(400);
  });
});
