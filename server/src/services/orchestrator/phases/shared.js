import { runTask } from '../taskRunner.js';

export class RunCancelled extends Error {}

export const BUDGET_REASON = 'Run budget reached';

export const throwIfCancelled = (run) => {
  if (run.state.cancelled) throw new RunCancelled();
};

export const saveSnapshot = ({ id, repo, context }) =>
  repo.replaceSnapshot(id, { claims: context.allClaims(), sources: context.allSources() });

// verify, critic and report are saved as tasks too, so the run can be shown and replayed.
export const runPseudoTask = async (run, task) => {
  await run.repo.createTasks(run.id, [{ ...task, round: task.round ?? 1 }]);
  return runTask({ run, task });
};

export const normalizeGoal = (goal) => goal.toLowerCase().replace(/\W+/g, ' ').trim();
