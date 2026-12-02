import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { API_URL } from '../api/http.js';
import { EVENT_TYPES, TERMINAL_EVENTS } from '../api/eventTypes.js';
import { queryKeys } from '../api/queryKeys.js';
import { useRunStore } from '../store/runStore.js';

// Opens the live stream of a run and feeds every event into the run store.
// The server replays past events first, so this also rebuilds finished runs.
export const useRunStream = (runId) => {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!runId) return undefined;

    const { reset, apply, setConnection } = useRunStore.getState();
    reset(runId);
    setConnection('connecting');

    const source = new EventSource(`${API_URL}/research/${runId}/stream`);
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.research(runId) });
    };

    const onEvent = (message) => {
      const event = JSON.parse(message.data);
      apply(event);

      if (TERMINAL_EVENTS.includes(event.type)) {
        setConnection('closed');
        source.close();
        refresh();
        queryClient.invalidateQueries({ queryKey: queryKeys.history });
      } else if (event.type === 'factcheck:result') {
        refresh();
      }
    };

    source.onopen = () => setConnection('open');
    // The browser reconnects by itself (and sends Last-Event-ID) unless the stream is closed for good.
    source.onerror = () =>
      setConnection(source.readyState === EventSource.CLOSED ? 'error' : 'reconnecting');
    EVENT_TYPES.forEach((type) => source.addEventListener(type, onEvent));

    return () => source.close();
  }, [runId, queryClient]);
};
