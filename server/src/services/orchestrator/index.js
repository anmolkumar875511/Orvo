import { agents } from '../agents/index.js';
import { createEventHistory } from './eventHistory.js';
import { eventBus } from './eventBus.js';
import { createOrchestrator } from './orchestrator.js';
import { researchRepo } from './researchRepo.js';

export const orchestrator = createOrchestrator({ agents, repo: researchRepo, bus: eventBus });
export const eventHistory = createEventHistory({ bus: eventBus, repo: researchRepo });
