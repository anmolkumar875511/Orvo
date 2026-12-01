import { EventEmitter } from 'node:events';
import { EVENT_TYPES } from '../../config/constants.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';

export const createEventBus = ({ maxEventsPerRun = 500, maxRuns = 100, persist } = {}) => {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(0);
  const runs = new Map();

  const getRun = (runId) => {
    if (!runs.has(runId)) {
      if (runs.size >= maxRuns) runs.delete(runs.keys().next().value);
      runs.set(runId, { seq: 0, events: [] });
    }
    return runs.get(runId);
  };

  const emit = (runId, type, { agent = null, payload = {} } = {}) => {
    if (!EVENT_TYPES.includes(type)) {
      throw new AppError(`Unknown event type: ${type}`, 500, { code: 'BAD_EVENT' });
    }
    const run = getRun(runId);
    run.seq += 1;
    const event = { id: run.seq, runId, type, agent, payload, ts: Date.now() };

    run.events.push(event);
    if (run.events.length > maxEventsPerRun) run.events.shift();

    emitter.emit(runId, event);
    Promise.resolve(persist?.(event)).catch((err) =>
      logger.warn('Event persist failed', err.message),
    );
    return event;
  };

  const subscribe = (runId, handler) => {
    emitter.on(runId, handler);
    return () => emitter.off(runId, handler);
  };

  const replay = (runId, afterId = 0) =>
    (runs.get(runId)?.events ?? []).filter((event) => event.id > afterId);

  const clear = (runId) => runs.delete(runId);

  return { emit, subscribe, replay, clear };
};

export const eventBus = createEventBus();
