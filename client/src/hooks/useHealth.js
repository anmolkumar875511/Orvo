import { useQuery } from '@tanstack/react-query';
import { healthApi } from '../api/health.api.js';

export const useHealth = () =>
  useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => healthApi.get(signal),
    refetchInterval: 30_000,
    retry: false,
  });
