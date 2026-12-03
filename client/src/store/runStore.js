import { create } from 'zustand';
import { initialRunState, reduceEvent } from './runReducer.js';

// Live state of the run on screen. useRunStream feeds it; every panel reads from it.
export const useRunStore = create((set) => ({
  ...initialRunState(),
  reset: (runId) => set(initialRunState(runId)),
  apply: (event) => set((state) => reduceEvent(state, event)),
  setConnection: (connection) => set({ connection }),
}));
