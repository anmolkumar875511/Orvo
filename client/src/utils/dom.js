// Scrolls to a reference and flashes it, so the reader sees which source was meant.
export const jumpTo = (elementId) => {
  const element = document.getElementById(elementId);
  if (!element) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  element.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  element.focus({ preventScroll: true });
  element.classList.add('flash');
  setTimeout(() => element.classList.remove('flash'), 1400);
};
