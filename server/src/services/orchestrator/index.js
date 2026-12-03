import { agents } from '../agents/index.js';
import { llmClient } from '../llm/llmClient.js';
import { memoryService } from '../memory/memoryService.js';
import { createSourceScorer } from '../scoring/sourceScorer.js';
import { createEventHistory } from './eventHistory.js';
import { eventBus } from './eventBus.js';
import { createOrchestrator } from './orchestrator.js';
import { researchRepo } from './researchRepo.js';

export const orchestrator = createOrchestrator({
  agents,
  repo: researchRepo,
  bus: eventBus,
  scorer: createSourceScorer({ llm: llmClient }),
  memory: memoryService,
});
export const eventHistory = createEventHistory({ bus: eventBus, repo: researchRepo });
