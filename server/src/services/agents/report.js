import { CLAIM_STATUS } from '../../config/constants.js';
import { extractCitations, sanitizeCitations } from './format.js';

const claimView = (claim) => ({
  id: claim.id,
  text: claim.text,
  confidence: claim.confidence,
  sourceIds: claim.sourceIds,
  evidence: claim.evidence,
  notes: claim.notes,
});

// The model writes the answer text. The labels and sections come from code, never from the model.
export const buildReport = ({ output, claims, getSource, hasSource }) => {
  const answer = sanitizeCitations(output.answer, hasSource);
  const byStatus = (status) =>
    claims
      .filter((c) => c.status === status)
      .sort((a, b) => b.confidence - a.confidence)
      .map(claimView);

  const sections = {
    verified: byStatus(CLAIM_STATUS.VERIFIED),
    conflicting: byStatus(CLAIM_STATUS.CONFLICTING),
    uncertain: byStatus(CLAIM_STATUS.UNCERTAIN),
  };

  const cited = new Set(extractCitations(answer));
  for (const claim of claims) {
    [...claim.sourceIds, ...claim.evidence.against].forEach((id) => cited.add(id));
  }

  return {
    title: output.title,
    answer,
    keyTakeaways: output.keyTakeaways,
    limitations: output.limitations,
    sections,
    sources: [...cited].filter(hasSource).map(getSource),
  };
};
