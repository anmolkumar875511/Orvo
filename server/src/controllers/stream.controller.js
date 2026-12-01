import { TERMINAL_EVENTS } from '../config/constants.js';
import { eventBus } from '../services/orchestrator/eventBus.js';
import { openSse } from '../utils/sse.js';

const isTerminal = (event) => TERMINAL_EVENTS.includes(event.type);

export const stream = (req, res) => {
  const { id } = req.validated.params;
  const lastEventId = Number(req.get('last-event-id')) || 0;
  const sse = openSse(res);

  for (const event of eventBus.replay(id, lastEventId)) {
    sse.send(event);
    if (isTerminal(event)) return sse.close();
  }

  const unsubscribe = eventBus.subscribe(id, (event) => {
    sse.send(event);
    if (isTerminal(event)) {
      unsubscribe();
      sse.close();
    }
  });

  req.on('close', unsubscribe);
};
