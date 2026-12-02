import { AGENT_LIMITS } from '../config/constants.js';

export const today = (date) => `Today's date: ${date.toISOString().slice(0, 10)}.`;

export const toolProtocol = (tools) => `# How to use tools
Each turn, reply with ONE JSON object in one of two forms.

Call tools (up to ${AGENT_LIMITS.MAX_CALLS_PER_TURN} at once, they run in parallel):
{"action":"tools","calls":[{"tool":"<name>","input":{...}}]}

Give your final answer:
{"action":"final","output":{...}}

Available tools:
${JSON.stringify(tools)}

Rules:
- Tool results come back as observations. Sources are labeled [s1], [s2], and so on.
- Cite only source labels that an observation showed you. Never write a label or URL from memory.
- Do not repeat a tool call you already made.
- Use tools only when they help. Answer as soon as you have enough.`;

export const FORCE_FINAL =
  'Tool use is closed now. Reply with {"action":"final","output":{...}} using what you have.';

export const formatFindings = (outputs) =>
  outputs.length ? outputs.map((o) => `- (${o.taskId}) ${o.findings}`).join('\n') : '(nothing yet)';

export const formatClaims = (claims) =>
  claims.length
    ? claims
        .map((c) => {
          const cites = c.sourceIds.length ? c.sourceIds.join(', ') : 'no source';
          return `- [${c.id}] ${c.text} (sources: ${cites}; status: ${c.status})`;
        })
        .join('\n')
    : '(none)';

export const formatDocuments = (documents) =>
  documents.length
    ? `The user uploaded these documents (searchable with docRetrieval):\n${documents
        .map((d) => `- ${d.name} (id ${d.id})`)
        .join('\n')}`
    : '';

export const formatMemories = (memories) =>
  memories.length
    ? `Earlier research that may help (do not treat it as verified):\n${memories
        .map((m) => `- ${m.summary}`)
        .join('\n')}`
    : '';
