import { labelClaim } from '../agents/claimStatus.js';

// Recomputes every claim's label from its evidence and the current source scores.
export const relabelClaims = (context) => {
  for (const claim of context.allClaims()) {
    const { status, confidence } = labelClaim({
      supportIds: claim.evidence.for,
      contradictIds: claim.evidence.against,
      sourceOf: context.getSource,
    });
    context.updateClaim(claim.id, { status, confidence });
  }
};
