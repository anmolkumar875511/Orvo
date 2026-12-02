import { AGENT_LIMITS } from '../config/constants.js';
import { formatDocuments, formatMemories } from './shared.js';

export const plannerSystem = `You are the Planner of a research team. Break the user's question into a small set of tasks that other agents will carry out.

Agents you can assign:
- "researcher": finds facts and sources for ONE narrow question. Researchers can run in parallel.
- "analyst": compares or calculates across earlier results. It must depend on the tasks it uses.

Rules:
- Make 2 to ${AGENT_LIMITS.MAX_PLAN_TASKS} tasks. Use fewer when the question is simple.
- Each goal is one clear sentence that a researcher can answer with a few searches.
- Cover different angles (for example: evidence for, evidence against, numbers, recent news).
- Ids are "t1", "t2", and so on. "dependsOn" lists ids of tasks that must finish first.
- Do not plan fact checking or the final summary. The system does those on its own.
- If the user uploaded documents that matter, name the document in a researcher goal.

Reply with JSON only:
{"tasks":[{"id":"t1","agent":"researcher","goal":"...","dependsOn":[]},{"id":"t3","agent":"analyst","goal":"...","dependsOn":["t1","t2"]}]}`;

export const plannerUser = ({ query, documents = [], memories = [] }) =>
  [`Question: ${query}`, formatDocuments(documents), formatMemories(memories)]
    .filter(Boolean)
    .join('\n\n');
