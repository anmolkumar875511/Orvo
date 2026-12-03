import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../src/middlewares/errorHandler.js';
import { createReadOnlyGuard } from '../src/middlewares/readOnly.js';

const appWith = (enabled) => {
  const app = express();
  app.use(createReadOnlyGuard(enabled));
  app.all('/x', (_req, res) => res.json({ ok: true }));
  app.use(errorHandler);
  return app;
};

describe('read-only guard', () => {
  it('lets everything through when it is off', async () => {
    expect((await request(appWith(false)).post('/x')).status).toBe(200);
    expect((await request(appWith(false)).delete('/x')).status).toBe(200);
  });

  it('allows reading when it is on', async () => {
    expect((await request(appWith(true)).get('/x')).status).toBe(200);
    expect((await request(appWith(true)).options('/x')).status).toBeLessThan(400);
  });

  it.each(['post', 'put', 'patch', 'delete'])('blocks %s when it is on', async (method) => {
    const res = await request(appWith(true))[method]('/x');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('READ_ONLY');
  });
});
