import { AGENTS, ORCHESTRATOR, RESEARCH_STATUS, TASK_STATUS } from '../../config/constants.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { fallbackPlan } from '../agents/planner.js';
import { buildFallbackReport } from '../agents/report.js';
import { BudgetExceededError, createBudget } from '../llm/budgetGuard.js';
import { createRunContext } from './runContext.js';
import { nextBatch } from './taskGraph.js';
import { runTask, skipTask } from './taskRunner.js';

class RunCancelled extends Error {}

const BUDGET_REASON = 'Run budget reached';

const verifyTask = {
  id: ORCHESTRATOR.VERIFY_TASK_ID,
  agent: AGENTS.FACT_CHECKER,
  goal: 'Check the claims against independent sources',
  dependsOn: [],
};

const reportTask = {
  id: ORCHESTRATOR.REPORT_TASK_ID,
  agent: AGENTS.SUMMARIZER,
  goal: 'Write the final answer with citations',
  dependsOn: [],
};

const saveSnapshot = ({ id, repo, context }) =>
  repo.replaceSnapshot(id, { claims: context.allClaims(), sources: context.allSources() });

// plan -> execute (parallel, in dependency order) -> verify -> synthesize
const planPhase = async (run) => {
  const { id, query, repo, agents, context, emit } = run;
  await repo.updateResearch(id, { status: RESEARCH_STATUS.PLANNING });

  let plan;
  try {
    ({ plan } = await agents.planner.run({ id: 'plan', goal: query }, context));
  } catch (err) {
    if (err instanceof BudgetExceededError) throw err;
    logger.warn('Planning failed, using a single task:', err.message);
    plan = fallbackPlan(query);
  }

  await repo.updateResearch(id, { status: RESEARCH_STATUS.RUNNING, plan });
  await repo.createTasks(
    id,
    plan.tasks.map((t) => ({ ...t, round: 1 })),
  );
  emit('plan:created', { agent: AGENTS.PLANNER, payload: { tasks: plan.tasks } });
  return plan;
};

const executePhase = async (run, plan, state) => {
  const status = new Map(plan.tasks.map((t) => [t.id, TASK_STATUS.PENDING]));
  const statusOf = (taskId) => status.get(taskId);
  let budgetSpent = false;

  const skip = async (task, reason) => {
    status.set(task.id, TASK_STATUS.SKIPPED);
    await skipTask({ run, task, reason });
  };

  for (;;) {
    if (state.cancelled) throw new RunCancelled();

    if (budgetSpent) {
      for (const task of plan.tasks.filter((t) => statusOf(t.id) === TASK_STATUS.PENDING)) {
        await skip(task, BUDGET_REASON);
      }
      break;
    }

    const { ready, skip: toSkip } = nextBatch(plan.tasks, statusOf);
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
};

const runPseudoTask = async (run, task) => {
  await run.repo.createTasks(run.id, [{ ...task, round: 1 }]);
  return runTask({ run, task });
};

const verifyPhase = async (run) => {
  if (!run.budget.canAfford({ llmCalls: 1 })) {
    await run.repo.createTasks(run.id, [{ ...verifyTask, round: 1 }]);
    await skipTask({ run, task: verifyTask, reason: BUDGET_REASON });
    return;
  }
  await runPseudoTask(run, verifyTask);
  await saveSnapshot(run);
};

const reportPhase = async (run) => {
  const { context, query } = run;
  let report = null;
  let reason = BUDGET_REASON;

  if (run.budget.canAfford({ llmCalls: 1 })) {
    const outcome = await runPseudoTask(run, reportTask);
    report = outcome.result?.report ?? null;
    reason = outcome.error ? 'the summarizer failed' : reason;
  } else {
    await run.repo.createTasks(run.id, [{ ...reportTask, round: 1 }]);
    await skipTask({ run, task: reportTask, reason: BUDGET_REASON });
  }

  return (
    report ??
    buildFallbackReport({
      query,
      claims: context.allClaims(),
      getSource: context.getSource,
      hasSource: context.hasSource,
      reason: reason.toLowerCase(),
    })
  );
};

export const createOrchestrator = ({
  agents,
  repo,
  bus,
  makeBudget = createBudget,
  makeContext = createRunContext,
  maxActiveRuns = ORCHESTRATOR.MAX_ACTIVE_RUNS,
}) => {
  const active = new Map();

  const execute = async (job, state) => {
    const { id, query, documents = [] } = job;
    const budget = makeBudget();

    const emit = (type, data) => {
      const event = bus.emit(id, type, data);
      Promise.resolve(repo.saveEvent(event)).catch((err) =>
        logger.warn('Could not save event:', err.message),
      );
    };

    const context = makeContext({ runId: id, query, budget, publish: emit, documents });
    const run = { id, query, budget, context, emit, repo, agents };

    try {
      const plan = await planPhase(run);
      await executePhase(run, plan, state);

      if (!context.allClaims().length) {
        throw new AppError(
          'No evidence was gathered. Every research task failed or found nothing.',
          502,
          { code: 'NO_EVIDENCE' },
        );
      }

      if (state.cancelled) throw new RunCancelled();
      await verifyPhase(run);

      if (state.cancelled) throw new RunCancelled();
      const report = await reportPhase(run);

      await saveSnapshot(run);
      await repo.updateResearch(id, {
        status: RESEARCH_STATUS.DONE,
        finalReport: report,
        usage: budget.snapshot(),
        finishedAt: new Date(),
      });
      emit('report:ready', { agent: AGENTS.SUMMARIZER, payload: { title: report.title } });
    } catch (err) {
      await fail(run, err);
    }
  };

  const fail = async (run, err) => {
    const { id, repo, budget, emit } = run;
    const cancelled = err instanceof RunCancelled;
    const known = err instanceof AppError;
    if (!cancelled && !known) logger.error('Run crashed', err);

    const error = {
      message: cancelled
        ? 'Cancelled by the user'
        : known
          ? err.message
          : 'The run hit an unexpected error',
      code: cancelled ? 'CANCELLED' : (err.code ?? 'RUN_FAILED'),
    };

    try {
      await saveSnapshot(run);
      await repo.closeOpenTasks(id, error.message);
      await repo.updateResearch(id, {
        status: cancelled ? RESEARCH_STATUS.CANCELLED : RESEARCH_STATUS.FAILED,
        error,
        usage: budget.snapshot(),
        finishedAt: new Date(),
      });
    } catch (saveError) {
      logger.error('Could not save the failed run', saveError);
    }
    emit('run:failed', { payload: { ...error, cancelled } });
  };

  const hasCapacity = () => active.size < maxActiveRuns;

  // Starts a run in the background. The returned promise never rejects.
  const start = (job) => {
    if (!hasCapacity()) {
      throw new AppError('Too many research runs are in progress. Try again soon.', 429, {
        code: 'TOO_MANY_RUNS',
      });
    }
    const state = { cancelled: false };
    active.set(job.id, state);
    return execute(job, state).finally(() => active.delete(job.id));
  };

  // The current task finishes, then the run stops before the next step.
  const cancel = (id) => {
    const state = active.get(id);
    if (!state) return false;
    state.cancelled = true;
    return true;
  };

  return { start, cancel, hasCapacity, isActive: (id) => active.has(id) };
};
