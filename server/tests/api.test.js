import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { eventBus } from '../src/services/orchestrator/eventBus.js';
import { playFakeRun } from '../src/services/orchestrator/fakeRun.js';

const app = createApp();

describe('REST basics', () => {
  it('GET /health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects an invalid run id', async () => {
    const res = await request(app).get('/api/v1/research/bad id!/stream');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects broken JSON bodies', async () => {
    const res = await request(app)
      .post('/api/v1/dev/fake-run/abc')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_JSON');
  });
});

describe('Documents API', () => {
  it('requires a file', async () => {
    const res = await request(app).post('/api/v1/documents');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FILE_REQUIRED');
  });

  it('rejects unsupported file types', async () => {
    const res = await request(app)
      .post('/api/v1/documents')
      .attach('file', Buffer.from('MZ'), 'virus.exe');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE');
  });

  it('rejects files over the size limit', async () => {
    const res = await request(app)
      .post('/api/v1/documents')
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1, 'a'), 'big.txt');
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('rejects a malformed id on delete', async () => {
    const res = await request(app).delete('/api/v1/documents/not-an-id');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('SSE stream', () => {
  let server;
  let base;

  beforeAll(async () => {
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}/api/v1`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const readEvents = async (res) => {
    const text = await res.text();
    return text
      .split('\n\n')
      .filter((block) => block.includes('event:'))
      .map((block) => ({
        id: Number(/^id: (.+)$/m.exec(block)[1]),
        type: /^event: (.+)$/m.exec(block)[1],
        data: JSON.parse(/^data: (.+)$/m.exec(block)[1]),
      }));
  };

  it('streams a fake run live and closes on report:ready', async () => {
    const res = await fetch(`${base}/research/live-1/stream`);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const [events] = await Promise.all([readEvents(res), playFakeRun('live-1', { delayMs: 0 })]);

    expect(events[0].type).toBe('plan:created');
    expect(events.at(-1).type).toBe('report:ready');
    expect(events.map((e) => e.id)).toEqual(events.map((_, i) => i + 1));
    expect(events[0].data).toMatchObject({ runId: 'live-1', agent: 'planner' });
  });

  it('replays saved events to a late client and ends the stream', async () => {
    await playFakeRun('late-1', { delayMs: 0 });
    const events = await readEvents(await fetch(`${base}/research/late-1/stream`));
    expect(events).toHaveLength(eventBus.replay('late-1').length);
    expect(events.at(-1).type).toBe('report:ready');
  });

  it('resumes after Last-Event-ID', async () => {
    await playFakeRun('resume-1', { delayMs: 0 });
    const res = await fetch(`${base}/research/resume-1/stream`, {
      headers: { 'Last-Event-ID': '8' },
    });
    const events = await readEvents(res);
    expect(events.map((e) => e.id)).toEqual([9, 10]);
  });

  it('starts a fake run through the dev route', async () => {
    const res = await request(app).post('/api/v1/dev/fake-run/dev-1');
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ id: 'dev-1', status: 'playing' });
  });
});
