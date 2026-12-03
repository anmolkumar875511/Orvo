import { describe, expect, it, vi } from 'vitest';
import { createEventBus } from '../src/services/orchestrator/eventBus.js';

describe('eventBus', () => {
  it('numbers events per run and delivers them to subscribers', () => {
    const bus = createEventBus();
    const handler = vi.fn();
    bus.subscribe('r1', handler);

    bus.emit('r1', 'plan:created', { payload: { tasks: 2 } });
    bus.emit('r2', 'plan:created');
    bus.emit('r1', 'task:started', { agent: 'researcher' });

    expect(handler).toHaveBeenCalledTimes(2);
    expect(handler.mock.calls.map(([e]) => e.id)).toEqual([1, 2]);
    expect(handler.mock.calls[1][0]).toMatchObject({ runId: 'r1', agent: 'researcher' });
  });

  it('stops delivering after unsubscribe', () => {
    const bus = createEventBus();
    const handler = vi.fn();
    const off = bus.subscribe('r1', handler);
    off();
    bus.emit('r1', 'plan:created');
    expect(handler).not.toHaveBeenCalled();
  });

  it('replays history after a given id', () => {
    const bus = createEventBus();
    bus.emit('r1', 'plan:created');
    bus.emit('r1', 'task:started');
    bus.emit('r1', 'task:done');
    expect(bus.replay('r1').map((e) => e.id)).toEqual([1, 2, 3]);
    expect(bus.replay('r1', 2).map((e) => e.id)).toEqual([3]);
    expect(bus.replay('missing')).toEqual([]);
  });

  it('rejects unknown event types', () => {
    const bus = createEventBus();
    expect(() => bus.emit('r1', 'made:up')).toThrow(/Unknown event type/);
  });

  it('keeps only the newest events and runs', () => {
    const bus = createEventBus({ maxEventsPerRun: 2, maxRuns: 2 });
    ['plan:created', 'task:started', 'task:done'].forEach((t) => bus.emit('r1', t));
    expect(bus.replay('r1').map((e) => e.id)).toEqual([2, 3]);

    bus.emit('r2', 'plan:created');
    bus.emit('r3', 'plan:created');
    expect(bus.replay('r1')).toEqual([]);
  });

  it('sends every event to the persist sink and survives its failure', async () => {
    const persist = vi.fn().mockRejectedValue(new Error('db down'));
    const bus = createEventBus({ persist });
    expect(() => bus.emit('r1', 'plan:created')).not.toThrow();
    await Promise.resolve();
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
