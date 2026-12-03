const MAX_EVENTS = 600;

export const initialRunState = (runId = null) => ({
  runId,
  connection: 'idle', // idle | connecting | open | reconnecting | closed | error
  status: 'planning', // planning | running | done | failed | cancelled
  planned: false,
  round: 1,
  tasks: {},
  taskOrder: [],
  toolCalls: [],
  claims: [],
  critiques: [],
  memories: [],
  factcheck: null,
  error: null,
  events: [],
  lastEventId: 0,
});

const ensureTask = (state, id, agent, goal = '') => {
  if (state.tasks[id]) return state;
  return {
    ...state,
    tasks: { ...state.tasks, [id]: { id, agent, goal, dependsOn: [], status: 'pending' } },
    taskOrder: [...state.taskOrder, id],
  };
};

const patchTask = (state, id, patch) => ({
  ...state,
  tasks: { ...state.tasks, [id]: { ...state.tasks[id], ...patch } },
});

// Pure: (state, event) -> state. Events already seen are ignored, so a reconnect that
// replays the past does no harm.
export const reduceEvent = (state, event) => {
  if (event.id <= state.lastEventId) return state;

  const { type, agent, payload = {}, ts } = event;
  let next = {
    ...state,
    lastEventId: event.id,
    events: [...state.events, event].slice(-MAX_EVENTS),
  };

  switch (type) {
    case 'plan:created': {
      const tasks = Object.fromEntries(
        payload.tasks.map((t) => [t.id, { ...t, status: 'pending' }]),
      );
      return {
        ...next,
        planned: true,
        status: 'running',
        memories: payload.memories ?? [],
        tasks: { ...next.tasks, ...tasks },
        taskOrder: [...new Set([...next.taskOrder, ...payload.tasks.map((t) => t.id)])],
      };
    }

    case 'task:started':
      next = ensureTask(next, payload.taskId, agent, payload.goal);
      return patchTask(next, payload.taskId, {
        status: 'running',
        goal: payload.goal ?? next.tasks[payload.taskId].goal,
        dependsOn: payload.dependsOn ?? next.tasks[payload.taskId].dependsOn,
        spawnedBy: payload.spawnedBy ?? next.tasks[payload.taskId].spawnedBy ?? null,
        round: payload.round ?? 1,
        startedAt: ts,
      });

    case 'task:done':
      next = ensureTask(next, payload.taskId, agent);
      return patchTask(next, payload.taskId, {
        status: payload.status,
        endedAt: ts,
        summary: payload.summary,
        error: payload.error,
        reason: payload.reason,
        claimCount: payload.claims,
      });

    case 'tool:called':
      return {
        ...next,
        toolCalls: [
          ...next.toolCalls,
          {
            id: event.id,
            taskId: payload.taskId,
            agent,
            tool: payload.tool,
            input: payload.input,
            status: 'running',
            startedAt: ts,
          },
        ],
      };

    case 'tool:result': {
      let matched = false;
      const toolCalls = next.toolCalls.map((call) => {
        if (matched || call.status !== 'running') return call;
        if (call.tool !== payload.tool || call.taskId !== payload.taskId) return call;
        matched = true;
        return {
          ...call,
          status: payload.ok ? 'done' : 'failed',
          summary: payload.summary,
          error: payload.error,
          endedAt: ts,
        };
      });
      return { ...next, toolCalls };
    }

    case 'claim:added':
      if (next.claims.some((c) => c.id === payload.id)) return next;
      return { ...next, claims: [...next.claims, { ...payload, agent }] };

    case 'factcheck:result':
      return { ...next, factcheck: payload };

    case 'round:started':
      return { ...next, round: payload.round };

    case 'critic:challenge': {
      const { round, taskId, gaps = [], conflicts = [], weakClaims = [], followUps = [] } = payload;
      const entry = { round, taskId, gaps, conflicts, weakClaims, followUps };
      let withTasks = next;
      for (const f of followUps) {
        withTasks = ensureTask(withTasks, f.id, f.agent, f.goal);
        withTasks = patchTask(withTasks, f.id, { spawnedBy: taskId, round, goal: f.goal });
      }
      return {
        ...withTasks,
        critiques: [...withTasks.critiques.filter((c) => c.round !== round), entry],
      };
    }

    case 'report:ready':
      return { ...next, status: 'done' };

    case 'run:failed':
      return {
        ...next,
        status: payload.cancelled ? 'cancelled' : 'failed',
        error: { message: payload.error, code: payload.code },
      };

    default:
      return next;
  }
};
