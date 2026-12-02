import { AGENTS } from '../../config/constants.js';
import { researcherSystem, researcherUser } from '../../prompts/researcher.js';
import { findingsOutputSchema } from '../../validators/agent.validator.js';
import { BaseAgent } from './BaseAgent.js';

export class Researcher extends BaseAgent {
  constructor(deps) {
    super({ role: AGENTS.RESEARCHER, ...deps });
  }

  get outputSchema() {
    return findingsOutputSchema;
  }

  buildPrompt(task, context) {
    return {
      system: researcherSystem,
      user: researcherUser({
        query: context.query,
        task,
        inputs: context.inputsFor(task),
        documents: context.documents,
      }),
    };
  }

  finish(output, task, context) {
    const { claims, sourceIds, notes } = this.recordClaims(output.claims, task, context);
    return {
      findings: output.findings,
      claims,
      sources: sourceIds,
      notes: [...output.notes, ...notes],
    };
  }
}
