import { cosine } from '../../utils/cosine.js';
import { logger } from '../../utils/logger.js';
import { credibilityOf } from './credibility.js';
import { detectTopicKind, freshnessOf } from './freshness.js';
import { combineScore, relevanceFromCosine } from './score.js';

const textOf = (source) => `${source.title}. ${source.snippet}`.trim();

// Scores sources from 0 to 1. Credibility and freshness are rules. Relevance compares the
// source text with the goal of the task that found it, using embeddings.
export const createSourceScorer = ({ llm, now = () => Date.now() }) => {
  const relevances = async (sources, goalOf) => {
    try {
      const goals = [...new Set(sources.map((s) => goalOf(s.id)))];
      const vectors = await llm.embed([...goals, ...sources.map(textOf)]);
      const goalVector = new Map(goals.map((goal, i) => [goal, vectors[i]]));
      return new Map(
        sources.map((source, i) => {
          const sourceVector = vectors[goals.length + i];
          const goal = goalVector.get(goalOf(source.id));
          return [source.id, relevanceFromCosine(cosine(goal, sourceVector))];
        }),
      );
    } catch (err) {
      logger.warn('Relevance scoring skipped:', err.message);
      return new Map();
    }
  };

  // Returns Map(sourceId -> { credibility, relevance, freshness, score }).
  const score = async ({ sources, goalOf, query }) => {
    if (!sources.length) return new Map();
    const kind = detectTopicKind(query);
    const relevance = await relevances(sources, goalOf);

    return new Map(
      sources.map((source) => {
        const isDocument = source.url?.startsWith('document://');
        const parts = {
          credibility: credibilityOf(source).value,
          relevance: relevance.get(source.id) ?? null,
          // An uploaded document has no publication date, so age says nothing about it.
          freshness: isDocument
            ? null
            : freshnessOf({ publishedAt: source.publishedAt, kind, now: now() }),
        };
        return [source.id, { ...parts, score: combineScore(parts) }];
      }),
    );
  };

  return { score };
};
