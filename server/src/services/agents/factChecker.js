import { AGENTS, AGENT_LIMITS, CLAIM_STATUS } from '../../config/constants.js';
import { factCheckerSystem, factCheckerUser } from '../../prompts/factChecker.js';
import { factCheckOutputSchema } from '../../validators/agent.validator.js';
import { BaseAgent } from './BaseAgent.js';
import { labelClaim } from './claimStatus.js';

const unique = (list) => [...new Set(list)];

// Claims with the thinnest support go first, because they gain the most from a check.
export const selectClaims = (task, context) => {
  const ids = task.claimIds?.length
    ? task.claimIds
    : context.inputsFor(task).flatMap((o) => (o.claims ?? []).map((c) => c.id));
  const pool = ids.length ? unique(ids).map((id) => context.getClaim(id)) : context.allClaims();

  return pool
    .filter(Boolean)
    .sort((a, b) => a.sourceIds.length - b.sourceIds.length)
    .slice(0, AGENT_LIMITS.FACT_CHECK_BATCH);
};

export class FactChecker extends BaseAgent {
  constructor(deps) {
    super({ role: AGENTS.FACT_CHECKER, ...deps });
  }

  get outputSchema() {
    return factCheckOutputSchema;
  }

  shortCircuit(task, context) {
    if (selectClaims(task, context).length) return null;
    return { findings: 'There were no claims to check.', claims: [], sources: [], notes: [] };
  }

  buildPrompt(task, context) {
    const claims = selectClaims(task, context);
    return {
      system: factCheckerSystem,
      user: factCheckerUser({ query: context.query, claims }),
      meta: { claimIds: claims.map((c) => c.id) },
    };
  }

  finish(output, _task, context, meta) {
    const allowed = new Set(meta.claimIds);
    const checked = new Set();
    const evidence = [];
    const updated = [];

    for (const check of output.checks) {
      if (!allowed.has(check.claimId) || checked.has(check.claimId)) continue;
      checked.add(check.claimId);

      const claim = context.getClaim(check.claimId);
      const found = check.verdict !== 'unverified';
      const newSupport = found ? check.supportIds.filter(context.hasSource) : [];
      const against = found ? check.contradictIds.filter(context.hasSource) : [];
      const support = unique([...claim.sourceIds, ...newSupport]);

      const { status, confidence } = labelClaim({
        supportIds: support,
        contradictIds: against,
        sourceOf: context.getSource,
      });

      evidence.push(...newSupport, ...against);
      updated.push(
        context.updateClaim(claim.id, {
          status,
          confidence,
          sourceIds: support,
          evidence: { for: support, against },
          notes: check.note ? [...claim.notes, check.note] : claim.notes,
        }),
      );
    }

    const count = (status) => updated.filter((c) => c.status === status).length;
    const summary = {
      checked: updated.length,
      verified: count(CLAIM_STATUS.VERIFIED),
      conflicting: count(CLAIM_STATUS.CONFLICTING),
      uncertain: count(CLAIM_STATUS.UNCERTAIN),
    };
    context.emit('factcheck:result', summary, this.role);

    const skipped = meta.claimIds.length - updated.length;
    return {
      findings: `Checked ${summary.checked} of ${meta.claimIds.length} claims: ${summary.verified} verified, ${summary.conflicting} conflicting, ${summary.uncertain} uncertain.`,
      claims: updated,
      sources: unique(evidence),
      notes: [...output.notes, ...(skipped ? [`${skipped} claim(s) were not checked.`] : [])],
    };
  }
}
