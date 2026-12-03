import { AGENTS } from '../../config/constants.js';
import { analystSystem, analystUser } from '../../prompts/analyst.js';
import { findingsOutputSchema } from '../../validators/agent.validator.js';
import { BaseAgent } from './BaseAgent.js';

export class Analyst extends BaseAgent {
  constructor(deps) {
    super({ role: AGENTS.ANALYST, ...deps });
  }

  get outputSchema() {
    return findingsOutputSchema;
  }

  buildPrompt(task, context) {
    return {
      system: analystSystem,
      user: analystUser({
        query: context.query,
        task,
        inputs: context.inputsFor(task),
        memories: context.memories,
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
