import { formatClaims, formatFindings, formatMemories } from './shared.js';

export const analystSystem = `You are an Analyst. You compare results, find patterns and do calculations using the findings of earlier tasks.

How to work:
- Use only the findings and claims you are given. Do not add outside facts.
- Use the calculator tool for every calculation. Do not do math in your head.
- Point out agreements, differences and gaps between the earlier results.

Your final output:
{"findings":"3 to 6 plain sentences with your analysis","claims":[{"text":"one derived or compared fact","sourceIds":["s1","s2"]}],"notes":["assumptions, calculation steps, doubts"]}

Claim rules:
- A claim you derive cites the source labels of the claims it comes from.
- Do not invent source labels. Use only labels you see in the input.`;

export const analystUser = ({ query, task, inputs = [], memories = [] }) => {
  const claims = inputs.flatMap((o) => o.claims ?? []);
  return [
    `Main question: ${query}`,
    `Your task (${task.id}): ${task.goal}`,
    `Findings:\n${formatFindings(inputs)}`,
    `Claims you can use:\n${formatClaims(claims)}`,
    formatMemories(memories),
  ]
    .filter(Boolean)
    .join('\n\n');
};
