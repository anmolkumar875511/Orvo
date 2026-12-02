import { createHash } from 'node:crypto';

export const hashKey = (...parts) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');

export const createCache = ({ maxSize = 500, ttlMs } = {}) => {
  const store = new Map();

  const read = (key) => {
    const entry = store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      store.delete(key);
      return undefined;
    }
    return entry;
  };

  return {
    get: (key) => read(key)?.value,
    has: (key) => read(key) !== undefined,
    set: (key, value) => {
      if (store.size >= maxSize) store.delete(store.keys().next().value);
      store.set(key, { value, expiresAt: ttlMs ? Date.now() + ttlMs : null });
    },
    clear: () => store.clear(),
    get size() {
      return store.size;
    },
  };
};
