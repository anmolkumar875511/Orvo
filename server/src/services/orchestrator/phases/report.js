import { AGENTS } from '../../../config/constants.js';
import { buildFallbackReport } from '../../agents/report.js';
import { skipTask } from '../taskRunner.js';
import { BUDGET_REASON, runPseudoTask } from './shared.js';

// The Summarizer writes the report. If it cannot, a report is built from the claims alone.
export const reportPhase = async (run, afterTaskId) => {
  const { context, query, budget, repo, id } = run;
  const task = {
    id: 'report',
    agent: AGENTS.SUMMARIZER,
    goal: 'Write the final answer with citations',
    dependsOn: [afterTaskId],
  };

  let report = null;
  let reason = BUDGET_REASON;

  if (budget.canAfford({ llmCalls: 1 })) {
    const outcome = await runPseudoTask(run, task);
    report = outcome.result?.report ?? null;
    if (outcome.error) reason = 'the summarizer failed';
  } else {
    await repo.createTasks(id, [{ ...task, round: 1 }]);
    await skipTask({ run, task, reason: BUDGET_REASON });
  }

  report ??= buildFallbackReport({
    query,
    claims: context.allClaims(),
    getSource: context.getSource,
    hasSource: context.hasSource,
    reason: reason.toLowerCase(),
  });
  return { ...report, rounds: context.allCritiques() };
};
