import { Card, StatusDot } from '../ui';

const CAPTION = {
  idle: 'Not needed',
  waiting: 'Waiting',
  running: 'Working',
  done: 'Done',
  failed: 'Failed',
};

function AgentCard({ agent }) {
  const caption =
    agent.taskCount > 1 && agent.status !== 'idle'
      ? `${agent.doneCount}/${agent.taskCount} done`
      : CAPTION[agent.status];

  return (
    <li className="flex items-start gap-3 py-2.5">
      <StatusDot status={agent.status} className="mt-1.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium">{agent.label}</span>
          <span className="text-xs text-muted">{caption}</span>
        </div>
        <p className="truncate text-xs text-muted">{agent.activeGoal ?? agent.does}</p>
      </div>
    </li>
  );
}

export function AgentStatusBar({ agents }) {
  return (
    <Card className="px-4 py-2">
      <h2 className="sr-only">Agents</h2>
      <ul className="divide-y divide-line">
        {agents.map((agent) => (
          <AgentCard key={agent.role} agent={agent} />
        ))}
      </ul>
    </Card>
  );
}
