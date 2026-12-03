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
    summary: output.summary ?? null,
    topics: output.topics ?? [],
    rounds: [],
    sections,
    sources: [...cited].filter(hasSource).map(getSource),
  };
};

const SECTION_LABELS = [
  ['Verified', CLAIM_STATUS.VERIFIED],
  ['Sources disagree', CLAIM_STATUS.CONFLICTING],
  ['Uncertain', CLAIM_STATUS.UNCERTAIN],
];

const cite = (claim) => claim.sourceIds.map((id) => `[${id}]`).join('');

// Used when the Summarizer cannot run (model error or spent budget). No model needed.
export const buildFallbackReport = ({ query, claims, getSource, hasSource, reason }) => {
  const blocks = SECTION_LABELS.map(([label, status]) => {
    const lines = claims
      .filter((c) => c.status === status)
      .map((c) => `- ${c.text} ${cite(c)}`.trim());
    return lines.length ? `**${label}**\n${lines.join('\n')}` : null;
  }).filter(Boolean);

  const answer = [
    `A written summary could not be produced (${reason}). These are the claims found for this question.`,
    ...blocks,
  ].join('\n\n');

  return buildReport({
    output: {
      title: `Findings: ${query}`.slice(0, 110),
      answer,
      keyTakeaways: claims
        .filter((c) => c.status === CLAIM_STATUS.VERIFIED)
        .slice(0, 3)
        .map((c) => c.text),
      limitations: [`The summary was built without the language model: ${reason}.`],
    },
    claims,
    getSource,
    hasSource,
  });
};
