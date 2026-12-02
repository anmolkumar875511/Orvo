import { http } from './http.js';

export const documentApi = {
  list: (signal) => http.get('/documents', { signal }),
  upload: (file) => {
    const form = new FormData();
    form.append('file', file);
    return http.upload('/documents', form);
  },
  remove: (id) => http.delete(`/documents/${id}`),
};
