export const AGENTS = Object.freeze({
  PLANNER: 'planner',
  RESEARCHER: 'researcher',
  ANALYST: 'analyst',
  FACT_CHECKER: 'factChecker',
  CRITIC: 'critic',
  SUMMARIZER: 'summarizer',
});

export const MODEL_TIER = Object.freeze({ FAST: 'fast', SMART: 'smart' });

export const AGENT_TIER = Object.freeze({
  [AGENTS.PLANNER]: MODEL_TIER.FAST,
  [AGENTS.RESEARCHER]: MODEL_TIER.FAST,
  [AGENTS.ANALYST]: MODEL_TIER.FAST,
  [AGENTS.FACT_CHECKER]: MODEL_TIER.FAST,
  [AGENTS.CRITIC]: MODEL_TIER.SMART,
  [AGENTS.SUMMARIZER]: MODEL_TIER.SMART,
});

export const AGENT_MAX_TOKENS = Object.freeze({
  [AGENTS.PLANNER]: 800,
  [AGENTS.RESEARCHER]: 1200,
  [AGENTS.ANALYST]: 1200,
  [AGENTS.FACT_CHECKER]: 1200,
  [AGENTS.CRITIC]: 1000,
  [AGENTS.SUMMARIZER]: 2000,
});

export const EVENT_TYPES = Object.freeze([
  'plan:created',
  'task:started',
  'tool:called',
  'tool:result',
  'claim:added',
  'task:done',
  'factcheck:result',
  'critic:challenge',
  'round:started',
  'report:ready',
  'run:failed',
]);

export const TERMINAL_EVENTS = Object.freeze(['report:ready', 'run:failed']);

export const API_PREFIX = '/api/v1';

export const TOOLS = Object.freeze({
  WEB_SEARCH: 'webSearch',
  WIKIPEDIA: 'wikipedia',
  CALCULATOR: 'calculator',
  DOC_RETRIEVAL: 'docRetrieval',
});

export const TOOL_ACCESS = Object.freeze({
  [AGENTS.PLANNER]: [],
  [AGENTS.RESEARCHER]: [TOOLS.WEB_SEARCH, TOOLS.WIKIPEDIA, TOOLS.DOC_RETRIEVAL],
  [AGENTS.ANALYST]: [TOOLS.CALCULATOR],
  [AGENTS.FACT_CHECKER]: [TOOLS.WEB_SEARCH, TOOLS.DOC_RETRIEVAL],
  [AGENTS.CRITIC]: [TOOLS.WEB_SEARCH],
  [AGENTS.SUMMARIZER]: [],
});

export const DOCUMENTS = Object.freeze({
  MAX_UPLOAD_BYTES: 10 * 1024 * 1024,
  ALLOWED_EXTENSIONS: ['.pdf', '.txt', '.md'],
  CHUNK_SIZE: 800,
  CHUNK_OVERLAP: 100,
  MAX_CHUNKS: 300,
  EMBED_BATCH: 64,
  MIN_SCORE: 0.15,
  DEFAULT_TOP_K: 4,
});

export const CLAIM_STATUS = Object.freeze({
  VERIFIED: 'verified',
  CONFLICTING: 'conflicting',
  UNCERTAIN: 'uncertain',
});

export const PLANNABLE_AGENTS = Object.freeze([AGENTS.RESEARCHER, AGENTS.ANALYST]);

export const AGENT_LIMITS = Object.freeze({
  MAX_PLAN_TASKS: 6,
  MAX_CALLS_PER_TURN: 3,
  MAX_OBSERVATION_CHARS: 6000,
  MAX_CLAIMS_PER_TASK: 6,
  MAX_FOLLOW_UPS: 3,
  FACT_CHECK_BATCH: 8,
  // Tool turns an agent may take before it must give its final answer.
  TOOL_ROUNDS: Object.freeze({
    [AGENTS.RESEARCHER]: 2,
    [AGENTS.ANALYST]: 2,
    [AGENTS.FACT_CHECKER]: 2,
    [AGENTS.CRITIC]: 2,
  }),
});

export const RESEARCH_STATUS = Object.freeze({
  PLANNING: 'planning',
  RUNNING: 'running',
  CRITIQUING: 'critiquing',
  DONE: 'done',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
});

export const TASK_STATUS = Object.freeze({
  PENDING: 'pending',
  RUNNING: 'running',
  DONE: 'done',
  FAILED: 'failed',
  SKIPPED: 'skipped',
});

export const ORCHESTRATOR = Object.freeze({
  MAX_ACTIVE_RUNS: 3,
  VERIFY_TASK_ID: 'verify',
  REPORT_TASK_ID: 'report',
  MIN_QUERY_LENGTH: 5,
  MAX_QUERY_LENGTH: 1000,
  MAX_DOCUMENTS: 10,
  HISTORY_LIMIT: 20,
});

export const SCORING = Object.freeze({
  WEIGHTS: Object.freeze({ credibility: 0.45, relevance: 0.35, freshness: 0.2 }),
  // Cosine similarity of related text usually falls between these two values.
  RELEVANCE_FLOOR: 0.15,
  RELEVANCE_CEIL: 0.7,
  // Days after which a source counts half as fresh.
  HALF_LIFE_DAYS: Object.freeze({ news: 45, general: 1095 }),
  UNKNOWN_DATE_FRESHNESS: 0.5,
  DEFAULT_SCORE: 0.5,
});

export const LABEL = Object.freeze({
  MIN_INDEPENDENT: 2,
  VERIFIED_MIN_AVG: 0.5,
  CREDIBLE_MIN: 0.4,
});

export const MEMORY = Object.freeze({ TOP_K: 3, MIN_SCORE: 0.4, MAX_CANDIDATES: 300 });
