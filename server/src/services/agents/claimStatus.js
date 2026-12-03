import { CLAIM_STATUS, LABEL, SCORING } from '../../config/constants.js';

// Two pages from one site are not independent. Each uploaded document counts as one source.
export const independenceKey = (source) =>
  source.url?.startsWith('document://') ? source.url.split('#')[0] : source.domain || source.url;

const round = (n) => Math.round(n * 100) / 100;
const sum = (list) => list.reduce((a, b) => a + b, 0);
const mean = (list) => (list.length ? sum(list) / list.length : 0);
const scoreOf = (source) => source.score ?? SCORING.DEFAULT_SCORE;

// The best score of each independent site, so ten pages of one site count once.
const siteScores = (ids, sourceOf) => {
  const best = new Map();
  for (const id of ids) {
    const source = sourceOf(id);
    if (!source) continue;
    const key = independenceKey(source);
    best.set(key, Math.max(best.get(key) ?? 0, scoreOf(source)));
  }
  return [...best.values()];
};

// Pure label rule (the model never decides it):
//  - conflicting: credible sources on both sides
//  - verified:    2+ independent sites support it and their average score is high enough
//  - uncertain:   one site, weak sites, or no source
// Opposing sources that are not credible are treated as noise and do not cause a conflict.
export const labelClaim = ({ supportIds, contradictIds, sourceOf }) => {
  const support = siteScores(supportIds, sourceOf);
  const against = siteScores(contradictIds, sourceOf);
  const credible = (list) => list.filter((s) => s >= LABEL.CREDIBLE_MIN);

  if (credible(support).length && credible(against).length) {
    const forWeight = sum(credible(support));
    const againstWeight = sum(credible(against));
    const share = forWeight / (forWeight + againstWeight);
    return {
      status: CLAIM_STATUS.CONFLICTING,
      confidence: round(Math.min(0.8, Math.max(0.2, share))),
    };
  }

  if (support.length >= LABEL.MIN_INDEPENDENT && mean(support) >= LABEL.VERIFIED_MIN_AVG) {
    const extra = Math.min(support.length - LABEL.MIN_INDEPENDENT, 2);
    const confidence = Math.min(0.97, 0.5 + 0.4 * mean(support) + 0.05 * extra);
    return { status: CLAIM_STATUS.VERIFIED, confidence: round(confidence) };
  }

  if (support.length) {
    return {
      status: CLAIM_STATUS.UNCERTAIN,
      confidence: round(0.15 + 0.35 * Math.max(...support)),
    };
  }
  return { status: CLAIM_STATUS.UNCERTAIN, confidence: 0.1 };
};
