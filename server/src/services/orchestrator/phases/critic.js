import { AGENTS, RESEARCH_STATUS, TASK_STATUS } from '../../../config/constants.js';
import { logger } from '../../../utils/logger.js';
import { scorePhase } from './score.js';
import { executePhase } from './execute.js';
import { normalizeGoal, runPseudoTask, saveSnapshot, throwIfCancelled } from './shared.js';
import { verifyPhase } from './verify.js';

const annotate = (context, critique) => {
  const note = (claimId, text) => {
    const claim = context.getClaim(claimId);
    if (claim) context.updateClaim(claimId, { notes: [...claim.notes, text] });
  };
  critique.weakClaims.forEach((w) => note(w.claimId, `Critic: ${w.reason}`));
  critique.conflicts.forEach((c) =>
    c.claimIds.forEach((claimId) => note(claimId, `Critic: ${c.description}`)),
  );
};

// A follow-up that repeats a goal we already have is dropped.
const toTasks = (run, critique, round, criticId) => {
  const tasks = [];
  for (const followUp of critique.followUps) {
    const key = normalizeGoal(followUp.goal);
    if (run.knownGoals.has(key)) continue;
    run.knownGoals.add(key);
    tasks.push({
      id: `r${round}-f${tasks.length + 1}`,
      agent: followUp.agent,
      goal: followUp.goal,
      dependsOn: [],
      claimIds: followUp.claimIds,
      spawnedBy: criticId,
      round,
    });
  }
  return tasks;
};

const claimsAddedBy = (context, tasks) =>
  tasks.flatMap((t) => context.outputOf(t.id)?.claims ?? []).map((c) => c.id);

// Critic -> follow-up research -> re-check, for at most `maxCriticRounds` rounds.
// Returns the id of the last task, so the report can depend on it.
export const criticPhase = async (run, afterTaskId) => {
  const { id, repo, agents, context, emit, budget } = run;
  let previousId = afterTaskId;
  if (!agents.critic) return previousId;

  for (let round = 1; round <= run.maxCriticRounds; round += 1) {
    throwIfCancelled(run);
    if (!budget.canAfford({ llmCalls: 1 })) break;

    await repo.updateResearch(id, { status: RESEARCH_STATUS.CRITIQUING, round });
    emit('round:started', { agent: AGENTS.CRITIC, payload: { round } });

    const criticTask = {
      id: `critic-r${round}`,
      agent: AGENTS.CRITIC,
      goal: `Challenge the conclusions (round ${round})`,
      dependsOn: [previousId],
      round,
    };
    const outcome = await runPseudoTask(run, criticTask);
    if (outcome.error) {
      logger.warn('Critic failed, continuing without it:', outcome.error.message);
      break;
    }
    previousId = criticTask.id;

    const { critique } = outcome.result;
    annotate(context, critique);
    const followUps = toTasks(run, critique, round, criticTask.id);

    context.addCritique({
      round,
      taskId: criticTask.id,
      gaps: critique.gaps,
      conflicts: critique.conflicts,
      weakClaims: critique.weakClaims,
      followUps: followUps.map(({ id: taskId, agent, goal }) => ({
        id: taskId,
        agent,
        goal,
        status: TASK_STATUS.PENDING,
      })),
    });
    emit('critic:challenge', {
      agent: AGENTS.CRITIC,
      payload: { taskId: criticTask.id, round, ...context.allCritiques().at(-1) },
    });
    await repo.updateResearch(id, { rounds: context.allCritiques() });
    if (!followUps.length) break;

    await repo.createTasks(id, followUps);
    for (const task of followUps) run.goals.set(task.id, task.goal);
    const statuses = await executePhase(run, followUps);
    context.updateCritique(round, {
      followUps: context.allCritiques()[round - 1].followUps.map((f) => ({
        ...f,
        status: statuses.get(f.id),
      })),
    });

    await scorePhase(run);
    const added = claimsAddedBy(context, followUps);
    if (added.length) {
      previousId = await verifyPhase(run, {
        id: `verify-r${round}`,
        dependsOn: followUps.map((t) => t.id),
        claimIds: added,
        round,
        goal: `Check the new claims from round ${round}`,
      });
      await scorePhase(run);
    }

    await saveSnapshot(run);
    await repo.updateResearch(id, { rounds: context.allCritiques() });
  }
  return previousId;
};
