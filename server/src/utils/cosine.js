export const cosine = (a, b) => {
  if (a.length !== b.length) throw new RangeError('Vectors must have the same length');
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
};

// Items whose vector size differs from the query (e.g. old embedding model) are skipped.
export const topKBySimilarity = (queryVector, items, { k = 4, minScore = 0, getVector } = {}) =>
  items
    .filter((item) => getVector(item)?.length === queryVector.length)
    .map((item) => ({ item, score: cosine(queryVector, getVector(item)) }))
    .filter(({ score }) => score >= minScore)
    .sort((x, y) => y.score - x.score)
    .slice(0, k);
