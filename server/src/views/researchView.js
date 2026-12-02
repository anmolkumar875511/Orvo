import { ORCHESTRATOR } from '../config/constants.js';

const iso = (value) => (value ? new Date(value).toISOString() : null);

const taskView = (task) => ({
  id: task.key,
  agent: task.agent,
  goal: task.goal,
  dependsOn: task.dependsOn,
  status: task.status,
  round: task.round,
  output: task.output,
  error: task.error,
  startedAt: iso(task.startedAt),
  endedAt: iso(task.endedAt),
});

const claimView = (claim) => ({
  id: claim.key,
  text: claim.text,
  status: claim.status,
  confidence: claim.confidence,
  sourceIds: claim.sourceIds,
  taskIds: claim.supportingTaskIds,
  evidence: claim.evidence,
  notes: claim.criticNotes,
});

const sourceView = (source) => ({
  id: source.key,
  url: source.url,
  title: source.title,
  domain: source.domain,
  publishedAt: iso(source.publishedAt),
  snippet: source.snippet,
  score: source.score,
});

export const researchView = ({ research, tasks, claims, sources }) => ({
  id: String(research._id),
  query: research.query,
  status: research.status,
  round: research.round,
  plan: research.plan,
  report: research.finalReport,
  error: research.error,
  usage: research.usage,
  documentIds: research.documentIds,
  createdAt: iso(research.createdAt),
  finishedAt: iso(research.finishedAt),
  tasks: tasks.map(taskView),
  claims: claims.map(claimView),
  sources: sources.map(sourceView),
});

export const researchSummaryView = (research) => ({
  id: String(research._id),
  query: research.query,
  status: research.status,
  round: research.round,
  title: research.finalReport?.title ?? null,
  createdAt: iso(research.createdAt),
  finishedAt: iso(research.finishedAt),
});

// Planned tasks come first, then "verify" (after all of them), then "report" (after verify).
export const graphView = (tasks) => {
  const { VERIFY_TASK_ID: verify, REPORT_TASK_ID: report } = ORCHESTRATOR;
  const planned = tasks.filter((t) => t.key !== verify && t.key !== report);

  const nodes = tasks.map((t) => ({
    id: t.key,
    agent: t.agent,
    goal: t.goal,
    status: t.status,
    round: t.round,
  }));

  const edges = planned.flatMap((t) => t.dependsOn.map((dep) => ({ from: dep, to: t.key })));
  if (tasks.some((t) => t.key === verify)) {
    edges.push(...planned.map((t) => ({ from: t.key, to: verify })));
  }
  if (tasks.some((t) => t.key === report) && tasks.some((t) => t.key === verify)) {
    edges.push({ from: verify, to: report });
  }
  return { nodes, edges };
};
