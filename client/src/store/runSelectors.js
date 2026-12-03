import { AGENTS } from '../utils/agents.js';

export const TERMINAL_STATUSES = ['done', 'failed', 'cancelled'];
export const isTerminal = (status) => TERMINAL_STATUSES.includes(status);

// idle | waiting | running | done | failed
const agentStatus = (role, tasks, state) => {
  if (role === 'planner') {
    if (state.planned) return 'done';
    if (state.status === 'failed' || state.status === 'cancelled') return 'failed';
    return state.connection === 'idle' ? 'idle' : 'running';
  }
  if (!tasks.length) return 'idle';
  if (tasks.some((t) => t.status === 'running')) return 'running';
  if (tasks.some((t) => t.status === 'pending'))
    return isTerminal(state.status) ? 'idle' : 'waiting';
  return tasks.every((t) => t.status === 'failed') ? 'failed' : 'done';
};

export const selectAgents = (state) =>
  AGENTS.map((agent) => {
    const tasks = Object.values(state.tasks).filter((t) => t.agent === agent.role);
    const running = tasks.filter((t) => t.status === 'running');
    return {
      ...agent,
      status: agentStatus(agent.role, tasks, state),
      activeGoal: running[0]?.goal ?? null,
      runningCount: running.length,
      taskCount: tasks.length,
      doneCount: tasks.filter((t) => t.status === 'done').length,
    };
  });

export const selectTaskList = (state) => state.taskOrder.map((id) => state.tasks[id]);

export const selectProgress = (state) => {
  const tasks = selectTaskList(state);
  const finished = tasks.filter((t) => ['done', 'failed', 'skipped'].includes(t.status)).length;
  return { finished, total: tasks.length };
};

// Critic rounds with the live status of each follow-up task.
export const selectCritiqueRounds = (state) =>
  state.critiques.map((round) => ({
    ...round,
    followUps: round.followUps.map((f) => ({
      ...f,
      status: state.tasks[f.id]?.status ?? f.status,
    })),
  }));
