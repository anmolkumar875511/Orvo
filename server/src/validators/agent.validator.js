import { z } from 'zod';
import { AGENT_LIMITS, PLANNABLE_AGENTS } from '../config/constants.js';
import { validateTaskGraph } from '../services/orchestrator/taskGraph.js';

const text = (max) => z.string().trim().min(1).max(max);

// Models sometimes write "[s1]". Unknown ids are dropped later, so no format check here.
const ref = z.string().transform((value) => value.replace(/[[\]\s]/g, ''));

export const claimDraftSchema = z.object({
  text: text(400),
  sourceIds: z.array(ref).max(8).default([]),
});

export const findingsOutputSchema = z.object({
  findings: text(1500),
  claims: z.array(claimDraftSchema).max(12).default([]),
  notes: z.array(text(300)).max(6).default([]),
});

const plannedTaskSchema = z.object({
  id: z.string().regex(/^[\w-]{1,20}$/, 'Task id must be short letters, digits, - or _'),
  agent: z.enum(PLANNABLE_AGENTS),
  goal: text(300),
  dependsOn: z.array(z.string()).default([]),
});

export const plannerOutputSchema = z
  .object({ tasks: z.array(plannedTaskSchema).min(1).max(AGENT_LIMITS.MAX_PLAN_TASKS) })
  .superRefine(({ tasks }, ctx) => {
    const problem =
      validateTaskGraph(tasks) ??
      (tasks.find((t) => t.agent === 'analyst' && !t.dependsOn.length)
        ? 'Analyst tasks must depend on at least one earlier task'
        : null);
    if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['tasks'] });
  });

export const factCheckOutputSchema = z.object({
  checks: z
    .array(
      z.object({
        claimId: ref,
        verdict: z.enum(['supported', 'contradicted', 'unverified']),
        supportIds: z.array(ref).max(8).default([]),
        contradictIds: z.array(ref).max(8).default([]),
        note: text(300).optional(),
      }),
    )
    .max(AGENT_LIMITS.FACT_CHECK_BATCH * 2),
  notes: z.array(text(300)).max(6).default([]),
});

export const summarizerOutputSchema = z.object({
  title: text(120),
  answer: text(3000),
  keyTakeaways: z.array(text(300)).max(5).default([]),
  limitations: z.array(text(300)).max(4).default([]),
  // Kept as memory for later runs.
  summary: text(500).optional(),
  topics: z.array(text(40)).max(5).default([]),
});

export const criticOutputSchema = z.object({
  gaps: z.array(text(300)).max(5).default([]),
  conflicts: z
    .array(z.object({ description: text(300), claimIds: z.array(ref).max(6).default([]) }))
    .max(5)
    .default([]),
  weakClaims: z
    .array(z.object({ claimId: ref, reason: text(300) }))
    .max(8)
    .default([]),
  followUpTasks: z
    .array(
      z.object({
        agent: z.enum(['researcher', 'factChecker']),
        goal: text(300),
        claimIds: z.array(ref).max(8).default([]),
      }),
    )
    .max(6)
    .default([]),
});
