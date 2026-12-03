import { vi } from 'vitest';
import { AppError } from '../../src/utils/AppError.js';
import { buildReport } from '../../src/services/agents/report.js';
import { createBudget } from '../../src/services/llm/budgetGuard.js';
import { createEventBus } from '../../src/services/orchestrator/eventBus.js';
import { createOrchestrator } from '../../src/services/orchestrator/orchestrator.js';
import { source } from './agentKit.js';

export const RESEARCH_ID = '507f1f77bcf86cd799439011';

export const defaultPlan = {
  tasks: [
    { id: 't1', agent: 'researcher', goal: 'Find A', dependsOn: [] },
    { id: 't2', agent: 'researcher', goal: 'Find B', dependsOn: [] },
    { id: 't3', agent: 'analyst', goal: 'Compare', dependsOn: ['t1', 't2'] },
  ],
};

export const createFakeRepo = () => {
  const state = {
    research: { status: 'planning' },
    updates: [],
    tasks: new Map(),
    agentRuns: [],
    events: [],
    snapshot: null,
  };
  return {
    state,
    createResearch: vi.fn(async (data) => ({ _id: RESEARCH_ID, ...data })),
    findResearch: vi.fn(async () => state.research),
    getResearch: vi.fn(async () => ({
      research: state.research,
      tasks: [],
      claims: [],
      sources: [],
    })),
    listResearch: vi.fn(async () => []),
    updateResearch: vi.fn(async (_id, patch) => {
      Object.assign(state.research, patch);
      state.updates.push(patch);
    }),
    createTasks: vi.fn(async (_id, tasks) => {
      tasks.forEach((t) =>
        state.tasks.set(t.id, {
          key: t.id,
          agent: t.agent,
          goal: t.goal,
          dependsOn: t.dependsOn ?? [],
          spawnedBy: t.spawnedBy ?? null,
          round: t.round ?? 1,
          status: 'pending',
        }),
      );
    }),
    updateTask: vi.fn(async (_id, key, patch) => Object.assign(state.tasks.get(key), patch)),
    closeOpenTasks: vi.fn(async (_id, reason) => {
      for (const task of state.tasks.values()) {
        if (['pending', 'running'].includes(task.status))
          Object.assign(task, { status: 'skipped', error: reason });
      }
    }),
    saveAgentRun: vi.fn(async (data) => state.agentRuns.push(data)),
    replaceSnapshot: vi.fn(async (_id, snapshot) => {
      state.snapshot = snapshot;
    }),
    saveEvent: vi.fn(async (event) => state.events.push(event)),
    listEvents: vi.fn(async () => []),
  };
};

// Each researcher or analyst task registers one source and one claim.
const workResult = (task, context) => {
  const n = Number(task.id.replace(/\D/g, '')) || 1;
  const sourceId = context.registerSource(source(n));
  const claim = context.addClaim({
    text: `Fact from ${task.id}`,
    sourceIds: [sourceId],
    taskId: task.id,
    agent: task.agent,
  });
  return { findings: `Result of ${task.id}`, claims: [claim], sources: [sourceId], notes: [] };
};

export const stubAgents = (overrides = {}) => ({
  planner: {
    run: vi.fn(async () => ({
      findings: '',
      claims: [],
      sources: [],
      notes: [],
      plan: defaultPlan,
    })),
  },
  researcher: { run: vi.fn(async (task, context) => workResult(task, context)) },
  analyst: { run: vi.fn(async (task, context) => workResult(task, context)) },
  factChecker: {
    // Finds one more independent source for each claim it checks.
    run: vi.fn(async (task, context) => {
      const wanted = task.claimIds?.length ? new Set(task.claimIds) : null;
      const claims = context.allClaims().filter((c) => !wanted || wanted.has(c.id));
      claims.forEach((claim, i) => {
        const extra = context.registerSource(source(100 + i + Number(claim.id.slice(1)) * 10));
        const support = [...new Set([...claim.evidence.for, extra])];
        context.updateClaim(claim.id, {
          sourceIds: support,
          evidence: { for: support, against: [] },
        });
      });
      context.emit('factcheck:result', { checked: claims.length }, 'factChecker');
      return { findings: 'Checked', claims, sources: [], notes: [] };
    }),
  },
  summarizer: {
    run: vi.fn(async (_task, context) => {
      const report = buildReport({
        output: { title: 'Title', answer: 'Answer [s1].', keyTakeaways: [], limitations: [] },
        claims: context.allClaims(),
        getSource: context.getSource,
        hasSource: context.hasSource,
      });
      return { findings: report.answer, claims: [], sources: [], notes: [], report };
    }),
  },
  ...overrides,
});

export const setup = ({
  agents = stubAgents(),
  budget,
  maxActiveRuns,
  repo = createFakeRepo(),
  scorer,
  memory,
  maxCriticRounds = 2,
} = {}) => {
  const bus = createEventBus();
  const orchestrator = createOrchestrator({
    agents,
    repo,
    bus,
    maxActiveRuns,
    scorer,
    memory,
    maxCriticRounds,
    makeBudget: () => createBudget(budget ?? { maxLlmCalls: 50, maxToolCalls: 50 }),
  });
  const job = { id: RESEARCH_ID, query: 'Does sleep affect memory?', documents: [] };
  const run = () => orchestrator.start(job);
  const types = () => bus.replay(RESEARCH_ID).map((e) => e.type);
  return { orchestrator, bus, repo, agents, job, run, types };
};

export const gate = () => {
  let release;
  const promise = new Promise((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

export const boom = (message = 'boom') => new AppError(message, 502, { code: 'LLM_ERROR' });

export const noIssues = { gaps: [], conflicts: [], weakClaims: [], followUps: [] };

// A Critic that returns one prepared critique per round, then "no issues".
export const stubCritic = (...critiques) => {
  const queue = [...critiques];
  return {
    run: vi.fn(async () => ({
      findings: 'Critic reviewed',
      claims: [],
      sources: [],
      notes: [],
      critique: { ...noIssues, ...(queue.shift() ?? {}) },
    })),
  };
};

export const followUp = (goal, agent = 'researcher', claimIds = []) => ({ agent, goal, claimIds });
