import { create } from 'zustand';

export const TOAST_MS = { neutral: 4000, ok: 4000, bad: 8000 };
const MAX_VISIBLE = 3;

let nextId = 0;

export const useToastStore = create((set, get) => ({
  toasts: [],

  push: ({ tone = 'neutral', message }) => {
    // The same message twice in a row is noise, so show it once.
    const same = get().toasts.find((t) => t.tone === tone && t.message === message);
    if (same) return same.id;

    const id = ++nextId;
    set((state) => ({ toasts: [...state.toasts, { id, tone, message }].slice(-MAX_VISIBLE) }));
    return id;
  },

  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  clear: () => set({ toasts: [] }),
}));

// Use from hooks and utilities, where there is no component to call a hook in.
const show = (tone) => (message) => useToastStore.getState().push({ tone, message });

export const toast = { info: show('neutral'), success: show('ok'), error: show('bad') };
