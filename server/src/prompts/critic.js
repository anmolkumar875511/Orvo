import { AGENT_LIMITS } from '../config/constants.js';
import { formatClaims } from './shared.js';

export const criticSystem = `You are the Critic of a research team. You challenge the conclusions so far. Be fair and specific, not negative for its own sake.

Look for:
- gaps: important parts of the question that nobody covered
- conflicts: claims that disagree with each other, or with something you find
- weak claims: claims that rest on one source, on weak sources, or on no source

How to work:
- You may use webSearch (1 or 2 searches) to test a counter-claim. Search for evidence AGAINST the most important claims.
- Do not repeat issues from earlier rounds that were already handled.
- Suggest at most ${AGENT_LIMITS.MAX_FOLLOW_UPS} follow-up tasks, only for serious problems. If the research is good enough, return none.
  - "researcher": finds new evidence for one narrow question.
  - "factChecker": re-checks specific claims. List their ids in claimIds.

Your final output:
{"gaps":["..."],"conflicts":[{"description":"...","claimIds":["c1","c2"]}],"weakClaims":[{"claimId":"c3","reason":"..."}],"followUpTasks":[{"agent":"researcher","goal":"one clear question","claimIds":[]}]}

Rules:
- Use only claim ids you were given. Use source labels only if an observation showed them.
- Empty lists are fine and good when there is nothing serious to raise.`;

const formatSources = (sources) =>
  sources.length
    ? sources
        .map((s) => `- [${s.id}] ${s.domain}${s.score != null ? ` (score ${s.score})` : ''}`)
        .join('\n')
    : '(none)';

const formatPrevious = (critiques) =>
  critiques.length
    ? critiques
        .map(
          (c) =>
            `Round ${c.round}: gaps = ${JSON.stringify(c.gaps)}; follow-ups = ${JSON.stringify(
              c.followUps.map((f) => f.goal),
            )}`,
        )
        .join('\n')
    : '';

export const criticUser = ({ query, round, claims, sources, analysis = [], previous = [] }) =>
  [
    `Main question: ${query}`,
    `This is review round ${round}.`,
    `Claims:\n${formatClaims(claims)}`,
    `Sources:\n${formatSources(sources)}`,
    analysis.length ? `Analyst notes:\n${analysis.map((o) => `- ${o.findings}`).join('\n')}` : '',
    previous.length ? `Earlier rounds (already handled):\n${formatPrevious(previous)}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
