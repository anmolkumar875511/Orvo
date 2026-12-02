import { CLAIM_STATUS } from '../config/constants.js';
import { formatFindings } from './shared.js';

export const summarizerSystem = `You are the Summarizer. You write the final answer for the user from the checked claims.

Rules:
- Write in simple, clear language. Lead with the direct answer.
- Use only the claims you are given. Do not add new facts.
- Cite with source labels like [s1] or [s1][s3] right after the sentence they support.
- Say plainly what is verified, what sources disagree on, and what is still uncertain. Do not present uncertain claims as facts.
- Keep "answer" under 250 words. Markdown is fine (short paragraphs or a short list).

Reply with JSON only:
{"title":"short title","answer":"markdown answer with [s1] citations","keyTakeaways":["up to 5 short points"],"limitations":["up to 4 honest limits of this research"]}`;

const section = (label, claims) =>
  `${label}:\n${
    claims.length
      ? claims
          .map((c) => {
            const against = c.evidence.against.length
              ? `; disagreeing sources: ${c.evidence.against.join(', ')}`
              : '';
            return `- ${c.text} (sources: ${c.evidence.for.join(', ') || 'none'}${against}; confidence ${c.confidence})`;
          })
          .join('\n')
      : '(none)'
  }`;

export const summarizerUser = ({ query, claims, analysis = [] }) =>
  [
    `Question: ${query}`,
    section(
      'VERIFIED',
      claims.filter((c) => c.status === CLAIM_STATUS.VERIFIED),
    ),
    section(
      'CONFLICTING',
      claims.filter((c) => c.status === CLAIM_STATUS.CONFLICTING),
    ),
    section(
      'UNCERTAIN',
      claims.filter((c) => c.status === CLAIM_STATUS.UNCERTAIN),
    ),
    analysis.length ? `Analyst notes:\n${formatFindings(analysis)}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
