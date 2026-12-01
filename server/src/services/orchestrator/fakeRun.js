import { AGENTS } from '../../config/constants.js';
import { eventBus as defaultBus } from './eventBus.js';

const script = [
  ['plan:created', AGENTS.PLANNER, { tasks: 3 }],
  ['task:started', AGENTS.RESEARCHER, { taskId: 't1', goal: 'Find background facts' }],
  ['tool:called', AGENTS.RESEARCHER, { tool: 'webSearch', input: { query: 'demo query' } }],
  ['tool:result', AGENTS.RESEARCHER, { tool: 'webSearch', results: 3 }],
  ['claim:added', AGENTS.RESEARCHER, { text: 'Demo claim', sourceIds: ['s1'] }],
  ['task:done', AGENTS.RESEARCHER, { taskId: 't1' }],
  ['factcheck:result', AGENTS.FACT_CHECKER, { verified: 1, uncertain: 0 }],
  ['round:started', AGENTS.CRITIC, { round: 1 }],
  ['critic:challenge', AGENTS.CRITIC, { gaps: ['No second source'] }],
  ['report:ready', AGENTS.SUMMARIZER, { sections: ['verified', 'conflicting', 'uncertain'] }],
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Dev helper: plays a scripted run so SSE and the client can be tested without agents.
export const playFakeRun = async (runId, { delayMs = 400, bus = defaultBus } = {}) => {
  for (const [type, agent, payload] of script) {
    if (delayMs) await sleep(delayMs);
    bus.emit(runId, type, { agent, payload });
  }
};
