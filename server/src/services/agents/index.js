import { AGENTS } from '../../config/constants.js';
import { llmClient } from '../llm/llmClient.js';
import { toolRegistry } from '../tools/index.js';
import { Analyst } from './analyst.js';
import { Critic } from './critic.js';
import { FactChecker } from './factChecker.js';
import { Planner } from './planner.js';
import { Researcher } from './researcher.js';
import { Summarizer } from './summarizer.js';

export const createAgents = ({ llm = llmClient, tools = toolRegistry } = {}) => {
  const deps = { llm, tools };
  return {
    [AGENTS.PLANNER]: new Planner(deps),
    [AGENTS.RESEARCHER]: new Researcher(deps),
    [AGENTS.ANALYST]: new Analyst(deps),
    [AGENTS.FACT_CHECKER]: new FactChecker(deps),
    [AGENTS.CRITIC]: new Critic(deps),
    [AGENTS.SUMMARIZER]: new Summarizer(deps),
  };
};

export const agents = createAgents();
