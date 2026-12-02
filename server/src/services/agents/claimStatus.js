import { CLAIM_STATUS } from '../../config/constants.js';

// Two pages from one site are not independent. Each uploaded document counts as one source.
export const independenceKey = (source) =>
  source.url?.startsWith('document://') ? source.url.split('#')[0] : source.domain || source.url;

const round = (n) => Math.round(n * 100) / 100;

// Pure label rule. Phase 6 will weight this by source scores.
//  - verified:    2+ independent sources support it, none disagree
//  - conflicting: sources on both sides
//  - uncertain:   one source, none, or only opposing sources
export const labelClaim = ({ supportIds, contradictIds, sourceOf }) => {
  const keys = (ids) => new Set(ids.map(sourceOf).filter(Boolean).map(independenceKey));
  const support = keys(supportIds);
  const against = keys(contradictIds);

  if (support.size && against.size) return { status: CLAIM_STATUS.CONFLICTING, confidence: 0.5 };
  if (support.size >= 2) {
    return {
      status: CLAIM_STATUS.VERIFIED,
      confidence: round(Math.min(0.95, 0.7 + 0.1 * (support.size - 2))),
    };
  }
  return { status: CLAIM_STATUS.UNCERTAIN, confidence: support.size === 1 ? 0.3 : 0.1 };
};
