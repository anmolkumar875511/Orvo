import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../api/queryKeys.js';
import { researchApi } from '../api/research.api.js';
import { toast } from '../store/toastStore.js';

export const useCancelRun = (id) =>
  useMutation({
    mutationFn: () => researchApi.cancel(id),
    onSuccess: () => toast.info('Stopping after the current step'),
    onError: (error) => toast.error(error.message),
  });

export const useRerun = (id) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => researchApi.rerun(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.history }),
    onError: (error) => toast.error(error.message),
  });
};
