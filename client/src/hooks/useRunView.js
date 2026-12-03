import { useMemo } from 'react';
import { useRunStore } from '../store/runStore.js';
import {
  isTerminal,
  selectAgents,
  selectCritiqueRounds,
  selectProgress,
  selectTaskList,
} from '../store/runSelectors.js';
import { toFeed } from '../utils/feed.js';
import { useResearch } from './useResearch.js';
import { useRunStream } from './useRunStream.js';

const normalize = (status) => (status === 'critiquing' ? 'running' : status);

// Everything the workspace needs: live state from the stream, saved data from the API.
export const useRunView = (id) => {
  useRunStream(id);
  const research = useResearch(id);
  const live = useRunStore((state) => state);

  const apiStatus = normalize(research.data?.status);
  const status = isTerminal(live.status)
    ? live.status
    : isTerminal(apiStatus)
      ? apiStatus
      : live.events.length || !apiStatus
        ? live.status
        : apiStatus;

  const derived = useMemo(
    () => ({
      agents: selectAgents(live),
      tasks: selectTaskList(live),
      progress: selectProgress(live),
      feed: toFeed({ events: live.events, toolCalls: live.toolCalls }),
      rounds: selectCritiqueRounds(live),
    }),
    [live],
  );

  const saved = research.data;
  return {
    ...derived,
    status,
    isActive: !isTerminal(status),
    connection: live.connection,
    claimsFound: live.claims.length,
    factcheck: live.factcheck,
    error: live.error ?? saved?.error ?? null,
    query: saved?.query ?? null,
    report: saved?.report ?? null,
    rounds: saved?.report?.rounds?.length ? saved.report.rounds : derived.rounds,
    memories: saved?.memoriesUsed?.length ? saved.memoriesUsed : live.memories,
    live,
    savedSources: saved?.sources ?? [],
    usage: saved?.usage ?? null,
    notFound: research.error?.status === 404,
    loadError: research.error && research.error.status !== 404 ? research.error : null,
    isLoading: research.isPending,
  };
};
