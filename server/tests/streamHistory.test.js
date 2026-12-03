import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { gate } from './helpers/orchestratorKit.js';

const replay = vi.fn();

vi.mock('../src/services/orchestrator/index.js', () => ({
  eventHistory: { replay: (...args) => replay(...args) },
  orchestrator: { hasCapacity: () => true, start: vi.fn(), cancel: vi.fn() },
}));

const { createApp } = await import('../src/app.js');
const { eventBus } = await import('../src/services/orchestrator/eventBus.js');

const ID = 'abcdefabcdefabcdefabcdef';
const stored = (id, type) => ({ id, runId: ID, type, agent: null, payload: {}, ts: 1 });

describe('stream with saved history', () => {
  let server;
  let base;

  beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}/api/v1/research`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const ids = async (res) =>
    [...(await res.text()).matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1]));

  it('sends saved events and closes when they end the run', async () => {
    replay.mockResolvedValueOnce([stored(1, 'plan:created'), stored(2, 'report:ready')]);
    const res = await fetch(`${base}/${ID}/stream`);
    expect(await ids(res)).toEqual([1, 2]);
    expect(replay).toHaveBeenCalledWith(ID, 0);
  });

  it('holds live events while history loads, without losing or repeating any', async () => {
    const id = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    const hold = gate();
    replay.mockImplementationOnce(async () => {
      await hold.promise;
      return [{ ...stored(1, 'plan:created'), runId: id }];
    });

    const res = await fetch(`${base}/${id}/stream`);
    // These arrive while the saved events are still loading.
    eventBus.emit(id, 'plan:created'); // id 1 (also in history)
    eventBus.emit(id, 'task:started'); // id 2
    hold.release();
    await vi.waitFor(() => expect(replay).toHaveBeenCalled());
    setTimeout(() => eventBus.emit(id, 'report:ready'), 30); // id 3, live

    expect(await ids(res)).toEqual([1, 2, 3]);
  });

  it('keeps streaming live events if the saved ones cannot be loaded', async () => {
    const id = 'cccccccccccccccccccccccc';
    replay.mockRejectedValueOnce(new Error('db down'));
    const res = await fetch(`${base}/${id}/stream`);
    setTimeout(() => eventBus.emit(id, 'run:failed'), 30);
    expect(await ids(res)).toEqual([1]);
  });
});
