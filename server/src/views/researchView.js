const iso = (value) => (value ? new Date(value).toISOString() : null);

const taskView = (task) => ({
  id: task.key,
  agent: task.agent,
  goal: task.goal,
  dependsOn: task.dependsOn,
  spawnedBy: task.spawnedBy ?? null,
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
  credibility: source.credibility ?? null,
  relevance: source.relevance ?? null,
  freshness: source.freshness ?? null,
  score: source.score ?? null,
});

export const researchView = ({ research, tasks, claims, sources }) => ({
  id: String(research._id),
  query: research.query,
  status: research.status,
  round: research.round,
  rounds: research.rounds ?? [],
  memoriesUsed: research.memoriesUsed ?? [],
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

// Every task carries its real dependencies (including verify, critic and report), so the
// graph is just those links. Follow-up tasks also get a dashed link from the Critic that asked.
export const graphView = (tasks) => ({
  nodes: tasks.map((t) => ({
    id: t.key,
    agent: t.agent,
    goal: t.goal,
    status: t.status,
    round: t.round,
  })),
  edges: tasks.flatMap((t) => [
    ...t.dependsOn.map((dep) => ({ from: dep, to: t.key, kind: 'dependency' })),
    ...(t.spawnedBy ? [{ from: t.spawnedBy, to: t.key, kind: 'followup' }] : []),
  ]),
});
