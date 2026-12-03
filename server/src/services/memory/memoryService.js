import { MEMORY } from '../../config/constants.js';
import { assertDbReady } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { topKBySimilarity } from '../../utils/cosine.js';
import { llmClient } from '../llm/llmClient.js';
import { memoryRepo } from './memoryRepo.js';

const sameQuestion = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const createMemoryService = ({
  repo = memoryRepo,
  llm = llmClient,
  assertDb = assertDbReady,
} = {}) => {
  // Saves a short summary of a finished run, with an embedding to find it again.
  const remember = async ({ researchId, query, report }) => {
    if (!report?.summary) return null;
    const [embedding] = await llm.embed([`${query}\n${report.summary}`]);
    return repo.create({
      researchId,
      query,
      summary: report.summary,
      topics: report.topics ?? [],
      embedding,
    });
  };

  // The earlier research closest to this question. A rerun of the exact same question
  // does not get its own earlier answer back, so it stays a fresh look.
  const recall = async ({ query, k = MEMORY.TOP_K, minScore = MEMORY.MIN_SCORE }) => {
    const candidates = (await repo.candidates()).filter((m) => !sameQuestion(m.query, query));
    if (!candidates.length) return [];

    const [queryVector] = await llm.embed([query]);
    return topKBySimilarity(queryVector, candidates, {
      k,
      minScore,
      getVector: (m) => m.embedding,
    }).map(({ item, score }) => ({
      id: String(item._id),
      researchId: String(item.researchId),
      query: item.query,
      summary: item.summary,
      topics: item.topics,
      score: Math.round(score * 100) / 100,
    }));
  };

  const list = async () => {
    assertDb();
    return repo.list();
  };

  const remove = async (id) => {
    assertDb();
    const removed = await repo.remove(id);
    if (!removed) throw new AppError('Memory not found', 404, { code: 'NOT_FOUND' });
  };

  return { remember, recall, list, remove };
};

export const memoryService = createMemoryService();
