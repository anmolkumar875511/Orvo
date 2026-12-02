import { z } from 'zod';
import { ORCHESTRATOR } from '../config/constants.js';

export const createResearchSchema = z.object({
  query: z
    .string()
    .trim()
    .min(
      ORCHESTRATOR.MIN_QUERY_LENGTH,
      `Ask a fuller question (at least ${ORCHESTRATOR.MIN_QUERY_LENGTH} characters)`,
    )
    .max(
      ORCHESTRATOR.MAX_QUERY_LENGTH,
      `Keep the question under ${ORCHESTRATOR.MAX_QUERY_LENGTH} characters`,
    ),
  documentIds: z
    .array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid document id'))
    .max(ORCHESTRATOR.MAX_DOCUMENTS)
    .optional(),
});

export const listResearchQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(ORCHESTRATOR.HISTORY_LIMIT),
});
