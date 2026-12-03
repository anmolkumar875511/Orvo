import { TASK_STATUS } from '../../config/constants.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { BudgetExceededError } from '../llm/budgetGuard.js';
import { trackTask } from './taskTracker.js';

const preview = (text = '', max = 240) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const describeError = (err) => {
  if (err instanceof AppError) return err.message;
  logger.error('Task crashed', err);
  return 'The agent hit an unexpected error';
};

const slimOutput = (result) => ({
  findings: result.findings,
  claimIds: result.claims.map((c) => c.id),
  sourceIds: result.sources,
  notes: result.notes,
});

export const skipTask = async ({ run, task, reason }) => {
  const { id, repo, emit } = run;
  await repo.updateTask(id, task.id, {
    status: TASK_STATUS.SKIPPED,
    error: reason,
    endedAt: new Date(),
  });
  emit('task:done', {
    agent: task.agent,
    payload: { taskId: task.id, status: TASK_STATUS.SKIPPED, reason },
  });
};

// Runs one task. A failure is recorded and reported, never thrown, so one bad task
// cannot stop the whole run.
export const runTask = async ({ run, task }) => {
  const { id, context, budget, emit, repo, agents } = run;
  const tracker = trackTask({ context, budget, taskKey: task.id });

  await repo.updateTask(id, task.id, { status: TASK_STATUS.RUNNING, startedAt: new Date() });
  emit('task:started', {
    agent: task.agent,
    payload: {
      taskId: task.id,
      goal: task.goal,
      dependsOn: task.dependsOn ?? [],
      spawnedBy: task.spawnedBy ?? null,
      round: task.round ?? 1,
    },
  });

  let result = null;
  let error = null;
  try {
    result = await agents[task.agent].run(task, tracker.context);
    context.setOutput(task.id, result, task.agent);
  } catch (err) {
    error = err;
  }

  const message = error ? describeError(error) : null;
  const status = error ? TASK_STATUS.FAILED : TASK_STATUS.DONE;

  await repo.updateTask(id, task.id, {
    status,
    endedAt: new Date(),
    error: message,
    output: error ? null : slimOutput(result),
  });
  await repo.saveAgentRun({
    researchId: id,
    taskKey: task.id,
    agent: task.agent,
    toolCalls: tracker.toolCalls,
    usage: tracker.usage,
    tokensUsed: tracker.usage.tokens,
    error: message,
  });
  emit('task:done', {
    agent: task.agent,
    payload: error
      ? { taskId: task.id, status, error: message }
      : {
          taskId: task.id,
          status,
          summary: preview(result.findings),
          claims: result.claims.length,
        },
  });

  return { status, result, error, budgetStop: error instanceof BudgetExceededError };
};
