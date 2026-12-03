import { SCORING } from '../../config/constants.js';

const clamp01 = (n) => Math.min(1, Math.max(0, n));
const round = (n) => Math.round(n * 100) / 100;

export const relevanceFromCosine = (cosine) =>
  round(
    clamp01(
      (cosine - SCORING.RELEVANCE_FLOOR) / (SCORING.RELEVANCE_CEIL - SCORING.RELEVANCE_FLOOR),
    ),
  );

// score = 0.45 * credibility + 0.35 * relevance + 0.20 * freshness.
// A missing part (for example when embeddings are down) is left out and the weights are
// rescaled, so the score still runs from 0 to 1.
export const combineScore = (parts) => {
  const used = Object.entries(SCORING.WEIGHTS).filter(([key]) => parts[key] != null);
  if (!used.length) return SCORING.DEFAULT_SCORE;
  const total = used.reduce((sum, [, weight]) => sum + weight, 0);
  const weighted = used.reduce((sum, [key, weight]) => sum + weight * parts[key], 0);
  return round(weighted / total);
};
