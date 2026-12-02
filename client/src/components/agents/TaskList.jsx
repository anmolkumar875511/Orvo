import { agentLabel } from '../../utils/agents.js';
import { formatDuration } from '../../utils/format.js';
import { Card, StatusDot } from '../ui';

function TaskRow({ task }) {
  const duration =
    task.startedAt && task.endedAt ? formatDuration(task.endedAt - task.startedAt) : null;
  const note = task.error ?? task.reason;

  return (
    <li className="flex items-start gap-3 py-2.5">
      <StatusDot status={task.status} className="mt-1.5" />
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug">{task.goal}</p>
        <p className="mt-0.5 text-xs text-muted">
          <span className="font-mono">{task.id}</span> · {agentLabel(task.agent)}
          {duration && ` · ${duration}`}
        </p>
        {note && <p className="mt-0.5 text-xs text-bad">{note}</p>}
      </div>
    </li>
  );
}

export function TaskList({ tasks, progress }) {
  return (
    <Card className="px-4 py-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-medium">Tasks</h2>
        {progress.total > 0 && (
          <span className="text-xs text-muted">
            {progress.finished} of {progress.total}
          </span>
        )}
      </div>
      {tasks.length ? (
        <ul className="mt-1 divide-y divide-line">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-muted">Tasks appear once the plan is ready.</p>
      )}
    </Card>
  );
}
