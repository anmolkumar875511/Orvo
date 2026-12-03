import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { memoryApi } from '../api/memory.api.js';
import { queryKeys } from '../api/queryKeys.js';
import { toast } from '../store/toastStore.js';

export const useMemories = () =>
  useQuery({
    queryKey: queryKeys.memory,
    queryFn: ({ signal }) => memoryApi.list(signal),
    retry: false,
  });

export const useDeleteMemory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memoryApi.remove,
    onSuccess: () => {
      toast.success('Memory forgotten');
      return queryClient.invalidateQueries({ queryKey: queryKeys.memory });
    },
    onError: (error) => toast.error(error.message),
  });
};
