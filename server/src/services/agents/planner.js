import { AGENTS } from '../../config/constants.js';
import { plannerSystem, plannerUser } from '../../prompts/planner.js';
import { plannerOutputSchema } from '../../validators/agent.validator.js';
import { BaseAgent } from './BaseAgent.js';

// Used by the orchestrator when planning fails twice: one researcher takes the whole question.
export const fallbackPlan = (query) => ({
  tasks: [{ id: 't1', agent: AGENTS.RESEARCHER, goal: query, dependsOn: [] }],
});

export class Planner extends BaseAgent {
  constructor(deps) {
    super({ role: AGENTS.PLANNER, ...deps });
  }

  get outputSchema() {
    return plannerOutputSchema;
  }

  buildPrompt(task, context) {
    return {
      system: plannerSystem,
      user: plannerUser({
        query: context.query || task.goal,
        documents: context.documents,
        memories: context.memories,
      }),
    };
  }

  finish({ tasks }) {
    const plan = { tasks: tasks.map((t) => ({ ...t, dependsOn: [...new Set(t.dependsOn)] })) };
    return {
      findings: `Planned ${plan.tasks.length} task(s).`,
      claims: [],
      sources: [],
      notes: [],
      plan,
    };
  }
}
