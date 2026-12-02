import { AGENT_LIMITS } from '../../config/constants.js';

const SOURCE_FIELDS = ['url', 'title', 'domain', 'publishedAt', 'snippet'];
const pickSource = (result) => Object.fromEntries(SOURCE_FIELDS.map((k) => [k, result[k]]));

const describeResult = (result, id) => {
  const meta = [result.domain, result.publishedAt?.slice(0, 10)].filter(Boolean).join(', ');
  const match = typeof result.score === 'number' ? ` (match ${result.score})` : '';
  return `[${id}] ${result.title}${meta ? ` — ${meta}` : ''}${match}\n    ${result.snippet}`;
};

// Turns a tool result into text for the model. Search-like results are registered in the
// run context first, so every source the model sees has a label it can cite.
export const formatToolOutput = (output, context) => {
  if (Array.isArray(output.results)) {
    if (!output.results.length) return 'No results.';
    return output.results
      .map((result) => describeResult(result, context.registerSource(pickSource(result))))
      .join('\n');
  }
  if (output.result !== undefined) return `${output.expression} = ${output.result}`;
  return JSON.stringify(output);
};

export const clip = (text, max = AGENT_LIMITS.MAX_OBSERVATION_CHARS) =>
  text.length > max ? `${text.slice(0, max)}\n[truncated]` : text;

// Removes citations like [s9] when s9 is not a real source of this run.
export const sanitizeCitations = (text, hasSource) =>
  text
    .replace(/\[(s\d+(?:\s*,\s*s\d+)*)\]/g, (_, group) => {
      const kept = group.split(/\s*,\s*/).filter(hasSource);
      return kept.length ? `[${kept.join(', ')}]` : '';
    })
    .replace(/ +([.,;:])/g, '$1')
    .replace(/ {2,}/g, ' ');

export const extractCitations = (text) => [...text.matchAll(/\bs\d+\b/g)].map((m) => m[0]);
