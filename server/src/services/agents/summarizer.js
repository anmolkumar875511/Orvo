import { AGENTS } from '../../config/constants.js';
import { summarizerSystem, summarizerUser } from '../../prompts/summarizer.js';
import { summarizerOutputSchema } from '../../validators/agent.validator.js';
import { BaseAgent } from './BaseAgent.js';
import { buildReport } from './report.js';

export class Summarizer extends BaseAgent {
  constructor(deps) {
    super({ role: AGENTS.SUMMARIZER, ...deps });
  }

  get outputSchema() {
    return summarizerOutputSchema;
  }

  buildPrompt(_task, context) {
    return {
      system: summarizerSystem,
      user: summarizerUser({
        query: context.query,
        claims: context.allClaims(),
        analysis: context.allOutputs().filter((o) => o.agent === AGENTS.ANALYST),
        critiques: context.allCritiques(),
      }),
    };
  }

  finish(output, _task, context) {
    const report = buildReport({
      output,
      claims: context.allClaims(),
      getSource: context.getSource,
      hasSource: context.hasSource,
    });
    return {
      findings: report.answer,
      claims: [],
      sources: report.sources.map((s) => s.id),
      notes: report.limitations,
      report,
    };
  }
}
