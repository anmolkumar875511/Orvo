import { RESEARCH_STATUS, TASK_STATUS } from '../../config/constants.js';
import { AgentRun } from '../../models/AgentRun.js';
import { Claim } from '../../models/Claim.js';
import { Event } from '../../models/Event.js';
import { Research } from '../../models/Research.js';
import { Source } from '../../models/Source.js';
import { Task } from '../../models/Task.js';

const OPEN_RUN = [RESEARCH_STATUS.PLANNING, RESEARCH_STATUS.RUNNING, RESEARCH_STATUS.CRITIQUING];
const OPEN_TASK = [TASK_STATUS.PENDING, TASK_STATUS.RUNNING];

// All database access for runs lives here, so the orchestrator can be tested with a fake.
export const researchRepo = {
  createResearch: ({ query, documentIds }) => Research.create({ query, documentIds }),

  findResearch: (id) => Research.findById(id).select('status').lean(),

  getResearch: async (id) => {
    const research = await Research.findById(id).lean();
    if (!research) return null;
    const [tasks, claims, sources] = await Promise.all([
      Task.find({ researchId: id }).sort({ _id: 1 }).lean(),
      Claim.find({ researchId: id }).sort({ _id: 1 }).lean(),
      Source.find({ researchId: id }).sort({ _id: 1 }).lean(),
    ]);
    return { research, tasks, claims, sources };
  },

  listResearch: ({ limit }) =>
    Research.find()
      .select('query status round createdAt finishedAt finalReport.title')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),

  updateResearch: (id, patch) => Research.findByIdAndUpdate(id, { $set: patch }),

  createTasks: (researchId, tasks) =>
    Task.insertMany(
      tasks.map((t) => ({
        researchId,
        key: t.id,
        agent: t.agent,
        goal: t.goal,
        dependsOn: t.dependsOn ?? [],
        status: t.status ?? TASK_STATUS.PENDING,
        round: t.round ?? 1,
        spawnedBy: t.spawnedBy ?? null,
      })),
    ),

  updateTask: (researchId, key, patch) => Task.updateOne({ researchId, key }, { $set: patch }),

  closeOpenTasks: (researchId, reason) =>
    Task.updateMany(
      { researchId, status: { $in: OPEN_TASK } },
      { $set: { status: TASK_STATUS.SKIPPED, error: reason, endedAt: new Date() } },
    ),

  saveAgentRun: (data) => AgentRun.create(data),

  replaceSnapshot: async (researchId, { claims, sources }) => {
    await Promise.all([Claim.deleteMany({ researchId }), Source.deleteMany({ researchId })]);
    await Promise.all([
      claims.length &&
        Claim.insertMany(
          claims.map((c) => ({
            researchId,
            key: c.id,
            text: c.text,
            status: c.status,
            confidence: c.confidence,
            sourceIds: c.sourceIds,
            supportingTaskIds: [c.taskId].filter(Boolean),
            evidence: c.evidence,
            criticNotes: c.notes,
          })),
        ),
      sources.length &&
        Source.insertMany(
          sources.map((s) => ({
            researchId,
            key: s.id,
            url: s.url,
            title: s.title,
            domain: s.domain,
            publishedAt: s.publishedAt ? new Date(s.publishedAt) : null,
            snippet: s.snippet,
            credibility: s.credibility,
            relevance: s.relevance,
            freshness: s.freshness,
            score: s.score,
          })),
        ),
    ]);
  },

  saveEvent: (event) =>
    Event.create({
      researchId: event.runId,
      seq: event.id,
      type: event.type,
      agent: event.agent,
      payload: event.payload,
      ts: new Date(event.ts),
    }),

  listEvents: (researchId, afterSeq = 0) =>
    Event.find({ researchId, seq: { $gt: afterSeq } })
      .sort({ seq: 1 })
      .lean(),

  // Runs that were open when the server stopped can never finish.
  failStaleRuns: async (reason) => {
    await Research.updateMany(
      { status: { $in: OPEN_RUN } },
      {
        $set: {
          status: RESEARCH_STATUS.FAILED,
          error: { message: reason, code: 'SERVER_RESTARTED' },
          finishedAt: new Date(),
        },
      },
    );
    await Task.updateMany(
      { status: { $in: OPEN_TASK } },
      { $set: { status: TASK_STATUS.SKIPPED, error: reason, endedAt: new Date() } },
    );
  },
};
