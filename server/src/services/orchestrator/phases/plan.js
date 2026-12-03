import { AGENTS, RESEARCH_STATUS } from '../../../config/constants.js';
import { logger } from '../../../utils/logger.js';
import { fallbackPlan } from '../../agents/planner.js';
import { BudgetExceededError } from '../../llm/budgetGuard.js';
import { normalizeGoal } from './shared.js';

const memoryPreview = ({ id, researchId, query, summary, score }) => ({
  id,
  researchId,
  query,
  summary,
  score,
});

export const planPhase = async (run) => {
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

  const memories = context.memories.map(memoryPreview);
  await repo.updateResearch(id, { status: RESEARCH_STATUS.RUNNING, plan, memoriesUsed: memories });
  await repo.createTasks(
    id,
    plan.tasks.map((t) => ({ ...t, round: 1 })),
  );

  for (const task of plan.tasks) {
    run.goals.set(task.id, task.goal);
    run.knownGoals.add(normalizeGoal(task.goal));
  }
  emit('plan:created', { agent: AGENTS.PLANNER, payload: { tasks: plan.tasks, memories } });
  return plan;
};
