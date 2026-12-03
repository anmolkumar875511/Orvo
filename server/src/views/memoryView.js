export const memoryView = (memory) => ({
  id: String(memory._id),
  researchId: String(memory.researchId),
  query: memory.query,
  summary: memory.summary,
  topics: memory.topics,
  createdAt: memory.createdAt ? new Date(memory.createdAt).toISOString() : null,
});
