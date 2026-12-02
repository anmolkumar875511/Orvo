import { z } from 'zod';
import { DOCUMENTS, TOOLS } from '../../config/constants.js';
import { defineTool } from './registry.js';

const schema = z.object({
  query: z.string().trim().min(2).max(300),
  topK: z.number().int().min(1).max(8).default(DOCUMENTS.DEFAULT_TOP_K),
  documentIds: z.array(z.string()).max(10).optional(),
});

export const createDocRetrievalTool = ({ documentService }) =>
  defineTool({
    name: TOOLS.DOC_RETRIEVAL,
    description:
      "Search the user's uploaded documents. Returns the passages that best match the query, with a similarity score. Use it when the question refers to an uploaded file.",
    schema,
    execute: async ({ query, topK, documentIds }) => ({
      query,
      results: await documentService.search({ query, topK, documentIds }),
    }),
    summarize: (out) => `${out.results.length} passages`,
  });
