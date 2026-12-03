import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { documentApi } from '../api/document.api.js';
import { queryKeys } from '../api/queryKeys.js';
import { toast } from '../store/toastStore.js';

export const useDocuments = () =>
  useQuery({
    queryKey: queryKeys.documents,
    queryFn: ({ signal }) => documentApi.list(signal),
    retry: false,
  });

const useRefreshDocuments = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.documents });
};

export const useUploadDocument = () => {
  const refresh = useRefreshDocuments();
  return useMutation({
    mutationFn: documentApi.upload,
    onSuccess: (doc) => {
      toast.success(`Added ${doc?.name ?? 'your document'}`);
      return refresh();
    },
    onError: (error) => toast.error(error.message),
  });
};

export const useDeleteDocument = () => {
  const refresh = useRefreshDocuments();
  return useMutation({
    mutationFn: documentApi.remove,
    onSuccess: () => {
      toast.success('Document removed');
      return refresh();
    },
    onError: (error) => toast.error(error.message),
  });
};
