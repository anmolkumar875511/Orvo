import { describe, expect, it, vi } from 'vitest';
import { createEventBus } from '../src/services/orchestrator/eventBus.js';
import { createEventHistory } from '../src/services/orchestrator/eventHistory.js';

const ID = '507f1f77bcf86cd799439011';

describe('eventHistory', () => {
  it('uses memory when the bus has the events', async () => {
    const bus = createEventBus();
    const repo = { listEvents: vi.fn() };
    bus.emit(ID, 'plan:created');
    bus.emit(ID, 'task:started');

    const events = await createEventHistory({ bus, repo }).replay(ID, 1);

    expect(events.map((e) => e.id)).toEqual([2]);
    expect(repo.listEvents).not.toHaveBeenCalled();
  });

  it('reads saved events when memory has none, in the same shape', async () => {
    const repo = {
      listEvents: vi.fn(async () => [
        {
          seq: 1,
          type: 'plan:created',
          agent: 'planner',
          payload: { tasks: [] },
          ts: new Date('2026-11-25T00:00:00Z'),
        },
        {
          seq: 2,
          type: 'report:ready',
          agent: 'summarizer',
          payload: {},
          ts: new Date('2026-11-25T00:00:05Z'),
        },
      ]),
    };
    const events = await createEventHistory({ bus: createEventBus(), repo }).replay(ID, 0);

    expect(repo.listEvents).toHaveBeenCalledWith(ID, 0);
    expect(events[0]).toEqual({
      id: 1,
      runId: ID,
      type: 'plan:created',
      agent: 'planner',
      payload: { tasks: [] },
      ts: new Date('2026-11-25T00:00:00Z').getTime(),
    });
  });

  it('never asks the database about ids that are not run ids', async () => {
    const repo = { listEvents: vi.fn() };
    expect(await createEventHistory({ bus: createEventBus(), repo }).replay('demo-1')).toEqual([]);
    expect(repo.listEvents).not.toHaveBeenCalled();
  });
});
