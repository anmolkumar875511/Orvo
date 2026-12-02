import { http } from './http.js';

export const researchApi = {
  start: ({ query, documentIds }) => http.post('/research', { query, documentIds }),
  list: (limit = 30, signal) => http.get(`/research?limit=${limit}`, { signal }),
  get: (id, signal) => http.get(`/research/${id}`, { signal }),
  rerun: (id) => http.post(`/research/${id}/rerun`),
  cancel: (id) => http.post(`/research/${id}/cancel`),
};
