import { initialRunState, reduceEvent } from './runReducer.js';

// The state of the run after its first `count` events. Used to scrub through a finished run.
export const replayState = (events, count, runId = null) =>
  events.slice(0, count).reduce(reduceEvent, { ...initialRunState(runId), connection: 'closed' });
