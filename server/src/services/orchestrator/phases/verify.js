import { AGENTS } from '../../../config/constants.js';
import { skipTask } from '../taskRunner.js';
import { BUDGET_REASON, runPseudoTask, saveSnapshot } from './shared.js';

// Fact-checks claims. Without claimIds it takes the claims of the tasks it depends on.
export const verifyPhase = async (run, { id, dependsOn, claimIds, round = 1, goal }) => {
  const task = {
    id,
    agent: AGENTS.FACT_CHECKER,
    goal: goal ?? 'Check the claims against independent sources',
    dependsOn,
    claimIds,
    round,
  };

  if (!run.budget.canAfford({ llmCalls: 1 })) {
    await run.repo.createTasks(run.id, [task]);
    await skipTask({ run, task, reason: BUDGET_REASON });
    return task.id;
  }

  await runPseudoTask(run, task);
  await saveSnapshot(run);
  return task.id;
};
