import { logger } from '../../../utils/logger.js';
import { relabelClaims } from '../../scoring/relabel.js';

// Scores sources that have no score yet, then relabels every claim with the new scores.
export const scorePhase = async ({ context, scorer, query, goals }) => {
  const unscored = context.allSources().filter((s) => s.score == null);

  if (scorer && unscored.length) {
    const goalOf = (sourceId) => goals.get(context.sourceTask(sourceId)) ?? query;
    try {
      const scores = await scorer.score({ sources: unscored, query, goalOf });
      scores.forEach((value, sourceId) => context.setSourceScores(sourceId, value));
    } catch (err) {
      logger.warn('Source scoring skipped:', err.message);
    }
  }
  relabelClaims(context);
};
