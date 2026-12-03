import { TASK_STATUS } from '../../../config/constants.js';
import { nextBatch } from '../taskGraph.js';
import { runTask, skipTask } from '../taskRunner.js';
import { BUDGET_REASON, saveSnapshot, throwIfCancelled } from './shared.js';

// Runs tasks in dependency order. Tasks that can start together run together.
// Returns Map(taskId -> final status).
export const executePhase = async (run, tasks) => {
  const status = new Map(tasks.map((t) => [t.id, TASK_STATUS.PENDING]));
  const statusOf = (taskId) => status.get(taskId);
  let budgetSpent = false;

  const skip = async (task, reason) => {
    status.set(task.id, TASK_STATUS.SKIPPED);
    await skipTask({ run, task, reason });
  };

  for (;;) {
    throwIfCancelled(run);

    if (budgetSpent) {
      for (const task of tasks.filter((t) => statusOf(t.id) === TASK_STATUS.PENDING)) {
        await skip(task, BUDGET_REASON);
      }
      break;
    }

    const { ready, skip: toSkip } = nextBatch(tasks, statusOf);
    for (const task of toSkip) await skip(task, 'All tasks it depends on failed');
    if (!ready.length) {
      if (toSkip.length) continue;
      break;
    }

    const results = await Promise.all(ready.map((task) => runTask({ run, task })));
    ready.forEach((task, i) => status.set(task.id, results[i].status));
    budgetSpent = results.some((r) => r.budgetStop);
  }

  await saveSnapshot(run);
  return status;
};
