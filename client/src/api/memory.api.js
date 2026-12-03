import { http } from './http.js';

export const memoryApi = {
  list: (signal) => http.get('/memory', { signal }),
  remove: (id) => http.delete(`/memory/${id}`),
};
