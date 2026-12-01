import { http } from './http.js';

export const healthApi = {
  get: (signal) => http.get('/health', { signal }),
};
