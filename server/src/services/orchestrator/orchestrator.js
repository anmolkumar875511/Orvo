import { AGENTS, ORCHESTRATOR, RESEARCH_STATUS } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { createBudget } from '../llm/budgetGuard.js';
import { criticPhase } from './phases/critic.js';
import { executePhase } from './phases/execute.js';
import { planPhase } from './phases/plan.js';
import { reportPhase } from './phases/report.js';
import { scorePhase } from './phases/score.js';
import { RunCancelled, saveSnapshot, throwIfCancelled } from './phases/shared.js';
import { verifyPhase } from './phases/verify.js';
import { createRunContext } from './runContext.js';

// plan -> execute -> score -> verify -> critic loop -> report
export const createOrchestrator = ({
  agents,
  repo,
  bus,
  scorer = null,
  memory = null,
  makeBudget = createBudget,
  makeContext = createRunContext,
  maxActiveRuns = ORCHESTRATOR.MAX_ACTIVE_RUNS,
  maxCriticRounds = env.MAX_CRITIC_ROUNDS,
}) => {
  const active = new Map();

  // Earlier research that looks related. Memory is a bonus, so a failure here is not fatal.
  const recallMemories = async (query) => {
    if (!memory) return [];
    try {
      return await memory.recall({ query });
    } catch (err) {
      logger.warn('Memory recall skipped:', err.message);
      return [];
    }
  };

  const remember = async (run, report) => {
    if (!memory) return;
    try {
      await memory.remember({ researchId: run.id, query: run.query, report });
    } catch (err) {
      logger.warn('Could not save memory:', err.message);
    }
  };

  const fail = async (run, err) => {
    const { id, repo: db, budget, context, emit } = run;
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
      await db.closeOpenTasks(id, error.message);
      await db.updateResearch(id, {
        status: cancelled ? RESEARCH_STATUS.CANCELLED : RESEARCH_STATUS.FAILED,
        error,
        rounds: context.allCritiques(),
        usage: budget.snapshot(),
        finishedAt: new Date(),
      });
    } catch (saveError) {
      logger.error('Could not save the failed run', saveError);
    }
    emit('run:failed', { payload: { ...error, cancelled } });
  };

  const execute = async (job, state) => {
    const { id, query, documents = [] } = job;
    const budget = makeBudget();

    const emit = (type, data) => {
      const event = bus.emit(id, type, data);
      Promise.resolve(repo.saveEvent(event)).catch((err) =>
        logger.warn('Could not save event:', err.message),
      );
    };

    const memories = await recallMemories(query);
    const context = makeContext({ runId: id, query, budget, publish: emit, documents, memories });
    const run = {
      id,
      query,
      budget,
      context,
      emit,
      repo,
      agents,
      scorer,
      state,
      maxCriticRounds,
      goals: new Map(),
      knownGoals: new Set(),
    };

    try {
      const plan = await planPhase(run);
      await executePhase(run, plan.tasks);

      if (!context.allClaims().length) {
        throw new AppError(
          'No evidence was gathered. Every research task failed or found nothing.',
          502,
          { code: 'NO_EVIDENCE' },
        );
      }

      await scorePhase(run);
      throwIfCancelled(run);
      let last = await verifyPhase(run, {
        id: ORCHESTRATOR.VERIFY_TASK_ID,
        dependsOn: plan.tasks.map((t) => t.id),
      });
      await scorePhase(run);

      throwIfCancelled(run);
      last = await criticPhase(run, last);

      throwIfCancelled(run);
      const report = await reportPhase(run, last);

      await saveSnapshot(run);
      await repo.updateResearch(id, {
        status: RESEARCH_STATUS.DONE,
        finalReport: report,
        rounds: report.rounds,
        usage: budget.snapshot(),
        finishedAt: new Date(),
      });
      emit('report:ready', { agent: AGENTS.SUMMARIZER, payload: { title: report.title } });
      await remember(run, report);
    } catch (err) {
      await fail(run, err);
    }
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
