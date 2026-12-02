import { useQuery } from '@tanstack/react-query';
import { researchApi } from '../api/research.api.js';
import { queryKeys } from '../api/queryKeys.js';

// The saved run: query, report, claims, sources. Refetched when the stream says something changed.
export const useResearch = (id) =>
  useQuery({
    queryKey: queryKeys.research(id),
    queryFn: ({ signal }) => researchApi.get(id, signal),
    enabled: Boolean(id),
    retry: (count, error) => error.status !== 404 && error.status !== 503 && count < 1,
  });
