import { TERMINAL_EVENTS } from '../config/constants.js';
import { eventBus } from '../services/orchestrator/eventBus.js';
import { eventHistory } from '../services/orchestrator/index.js';
import { logger } from '../utils/logger.js';
import { openSse } from '../utils/sse.js';

const isTerminal = (event) => TERMINAL_EVENTS.includes(event.type);

// Sends past events first, then live ones. Live events that arrive while the past is
// still loading are held back, so nothing is lost or sent twice.
export const stream = async (req, res) => {
  const { id } = req.validated.params;
  let lastId = Number(req.get('last-event-id')) || 0;
  const sse = openSse(res);

  let live = false;
  let finished = false;
  const held = [];

  const deliver = (event) => {
    if (finished || event.id <= lastId) return;
    lastId = event.id;
    sse.send(event);
    if (isTerminal(event)) {
      finished = true;
      unsubscribe();
      sse.close();
    }
  };

  const unsubscribe = eventBus.subscribe(id, (event) => (live ? deliver(event) : held.push(event)));
  req.on('close', unsubscribe);

  try {
    for (const event of await eventHistory.replay(id, lastId)) deliver(event);
  } catch (err) {
    logger.warn('Could not load past events:', err.message);
  }

  live = true;
  held.forEach(deliver);
};
