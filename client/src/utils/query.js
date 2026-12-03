export const QUERY_LIMITS = { min: 5, max: 1000 };

export const validateQuery = (text) => {
  const length = text.trim().length;
  if (length < QUERY_LIMITS.min) {
    return `Ask a fuller question (at least ${QUERY_LIMITS.min} characters)`;
  }
  if (length > QUERY_LIMITS.max) return `Keep the question under ${QUERY_LIMITS.max} characters`;
  return null;
};

export const EXAMPLE_QUERIES = [
  {
    label: 'Conflicting evidence',
    query:
      'Is intermittent fasting better than regular calorie restriction for long-term weight loss?',
  },
  {
    label: 'Needs a calculation',
    query:
      'If I invest 5,000 a month for 15 years at a 9% yearly return, how much will I have and how much of it is growth?',
  },
  {
    label: 'Uses your document',
    query:
      'Summarize the main findings of my uploaded document and check them against other sources.',
  },
];
