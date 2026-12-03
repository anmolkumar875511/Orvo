import { AGENTS, AGENT_LIMITS } from '../../config/constants.js';
import { criticSystem, criticUser } from '../../prompts/critic.js';
import { criticOutputSchema } from '../../validators/agent.validator.js';
import { BaseAgent } from './BaseAgent.js';

const unique = (list) => [...new Set(list)];

// Keeps only what refers to real claims, and turns the follow-ups into something the
// orchestrator can run: at most three, and a fact-check request without claims becomes research.
export const normalizeCritique = (output, context) => {
  const known = (id) => context.getClaim(id) !== null;

  const followUps = output.followUpTasks.slice(0, AGENT_LIMITS.MAX_FOLLOW_UPS).map((task) => {
    const claimIds = unique(task.claimIds.filter(known));
    const checkable = task.agent === AGENTS.FACT_CHECKER && claimIds.length > 0;
    return {
      agent: checkable ? AGENTS.FACT_CHECKER : AGENTS.RESEARCHER,
      goal: task.goal,
      claimIds: checkable ? claimIds : [],
    };
  });

  return {
    gaps: output.gaps,
    conflicts: output.conflicts
      .map((c) => ({ description: c.description, claimIds: unique(c.claimIds.filter(known)) }))
      .filter((c) => c.description),
    weakClaims: output.weakClaims.filter((w) => known(w.claimId)),
    followUps,
  };
};

export class Critic extends BaseAgent {
  constructor(deps) {
    super({ role: AGENTS.CRITIC, ...deps });
  }

  get outputSchema() {
    return criticOutputSchema;
  }

  buildPrompt(task, context) {
    return {
      system: criticSystem,
      user: criticUser({
        query: context.query,
        round: task.round ?? 1,
        claims: context.allClaims(),
        sources: context.allSources(),
        analysis: context.allOutputs().filter((o) => o.agent === AGENTS.ANALYST),
        previous: context.allCritiques(),
      }),
    };
  }

  finish(output, _task, context) {
    const critique = normalizeCritique(output, context);
    const issues = critique.gaps.length + critique.conflicts.length + critique.weakClaims.length;
    return {
      findings: `Critic found ${issues} issue(s) and asked for ${critique.followUps.length} follow-up task(s).`,
      claims: [],
      sources: [],
      notes: [],
      critique,
    };
  }
}
