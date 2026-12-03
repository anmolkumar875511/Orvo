export const AGENTS = [
  { role: 'planner', label: 'Planner', does: 'Splits the question into tasks' },
  { role: 'researcher', label: 'Researcher', does: 'Finds facts and sources' },
  { role: 'analyst', label: 'Analyst', does: 'Compares and calculates' },
  { role: 'factChecker', label: 'Fact Checker', does: 'Checks claims against other sources' },
  { role: 'critic', label: 'Critic', does: 'Challenges the conclusions and finds gaps' },
  { role: 'summarizer', label: 'Summarizer', does: 'Writes the cited answer' },
];

export const agentLabel = (role) => AGENTS.find((a) => a.role === role)?.label ?? role ?? 'System';
