import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/AppError.js';

vi.mock('../src/services/documents/documentService.js', () => ({
  documentService: { ingest: vi.fn(), list: vi.fn(), remove: vi.fn(), search: vi.fn() },
}));

const { documentService } = await import('../src/services/documents/documentService.js');
const { createApp } = await import('../src/app.js');
const app = createApp();

const stored = {
  _id: '507f1f77bcf86cd799439011',
  name: 'notes.txt',
  mimeType: 'text/plain',
  size: 5,
  chunkCount: 1,
  uploadedAt: '2026-11-24T00:00:00.000Z',
  chunks: [{ text: 'secret', embedding: [1] }],
};

beforeEach(() => vi.clearAllMocks());

describe('documents routes', () => {
  it('uploads a file and returns a clean view without chunks', async () => {
    documentService.ingest.mockResolvedValue(stored);

    const res = await request(app)
      .post('/api/v1/documents')
      .attach('file', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: stored._id,
      name: 'notes.txt',
      mimeType: 'text/plain',
      size: 5,
      chunkCount: 1,
      uploadedAt: stored.uploadedAt,
    });
    const arg = documentService.ingest.mock.calls[0][0];
    expect(arg.name).toBe('notes.txt');
    expect(arg.buffer.toString()).toBe('hello');
  });

  it('passes service errors through as JSON', async () => {
    documentService.ingest.mockRejectedValue(
      new AppError('No readable text found', 422, { code: 'EMPTY_DOCUMENT' }),
    );
    const res = await request(app)
      .post('/api/v1/documents')
      .attach('file', Buffer.from(' '), 'empty.txt');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('EMPTY_DOCUMENT');
  });

  it('lists documents as views', async () => {
    documentService.list.mockResolvedValue([stored]);
    const res = await request(app).get('/api/v1/documents');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].chunks).toBeUndefined();
  });

  it('deletes a document, or returns 404', async () => {
    documentService.remove.mockResolvedValueOnce();
    const ok = await request(app).delete(`/api/v1/documents/${stored._id}`);
    expect(ok.status).toBe(204);
    expect(documentService.remove).toHaveBeenCalledWith(stored._id);

    documentService.remove.mockRejectedValueOnce(
      new AppError('Document not found', 404, { code: 'NOT_FOUND' }),
    );
    const missing = await request(app).delete(`/api/v1/documents/${stored._id}`);
    expect(missing.status).toBe(404);
  });
});
