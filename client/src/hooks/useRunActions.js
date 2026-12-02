import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../api/queryKeys.js';
import { researchApi } from '../api/research.api.js';

export const useCancelRun = (id) => useMutation({ mutationFn: () => researchApi.cancel(id) });

export const useRerun = (id) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => researchApi.rerun(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.history }),
  });
};
