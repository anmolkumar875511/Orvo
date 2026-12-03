import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { useToastStore } from '../src/store/toastStore.js';

afterEach(() => {
  cleanup();
  useToastStore.getState().clear();
  vi.unstubAllGlobals();
});

Element.prototype.scrollIntoView = vi.fn();
window.matchMedia =
  window.matchMedia ??
  ((query) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
