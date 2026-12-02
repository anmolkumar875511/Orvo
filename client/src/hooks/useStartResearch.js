import { useMutation, useQueryClient } from '@tanstack/react-query';
import { researchApi } from '../api/research.api.js';
import { queryKeys } from '../api/queryKeys.js';

export const useStartResearch = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: researchApi.start,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.history }),
  });
};
