import { createHash } from 'node:crypto';

export const hashKey = (...parts) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');

export const createCache = ({ maxSize = 500 } = {}) => {
  const store = new Map();

  return {
    get: (key) => store.get(key),
    has: (key) => store.has(key),
    set: (key, value) => {
      if (store.size >= maxSize) store.delete(store.keys().next().value);
      store.set(key, value);
    },
    clear: () => store.clear(),
    get size() {
      return store.size;
    },
  };
};
