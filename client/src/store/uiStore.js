import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const applyTheme = (theme) => document.documentElement.classList.toggle('dark', theme === 'dark');

const initialTheme = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

export const useUiStore = create(
  persist(
    (set, get) => ({
      theme: initialTheme(),
      setTheme: (theme) => {
        applyTheme(theme);
        set({ theme });
      },
      toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
    }),
    {
      name: 'orvo-ui',
      partialize: ({ theme }) => ({ theme }),
      onRehydrateStorage: () => (state) => state && applyTheme(state.theme),
    },
  ),
);
