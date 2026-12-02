import { useQuery } from '@tanstack/react-query';
import { researchApi } from '../api/research.api.js';
import { queryKeys } from '../api/queryKeys.js';

export const useHistory = () =>
  useQuery({
    queryKey: queryKeys.history,
    queryFn: ({ signal }) => researchApi.list(30, signal),
    retry: false,
  });
