import { SCORING } from '../../config/constants.js';

const DAY_MS = 86_400_000;
const round = (n) => Math.round(n * 100) / 100;

const NEWS_WORDS =
  /\b(latest|today|tonight|yesterday|this (week|month|year)|breaking|news|recent(ly)?|current(ly)?|right now|updates?|price of|stock|score|election)\b/i;

// News-type questions age sources faster than timeless ones.
export const detectTopicKind = (text = '') => (NEWS_WORDS.test(text) ? 'news' : 'general');

export const freshnessOf = ({ publishedAt, kind = 'general', now = Date.now() }) => {
  const time = publishedAt ? Date.parse(publishedAt) : NaN;
  if (Number.isNaN(time)) return SCORING.UNKNOWN_DATE_FRESHNESS;
  const ageDays = Math.max(0, (now - time) / DAY_MS);
  return round(0.5 ** (ageDays / SCORING.HALF_LIFE_DAYS[kind]));
};
