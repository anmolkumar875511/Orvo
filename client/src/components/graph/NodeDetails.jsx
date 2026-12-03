import { agentLabel } from '../../utils/agents.js';
import { formatDuration } from '../../utils/format.js';
import { Badge, Card } from '../ui';
import { ToolCallItem } from '../timeline/ToolCallItem.jsx';

const TONE = { done: 'ok', failed: 'bad', skipped: 'warn', running: 'accent', pending: 'neutral' };

function Section({ title, children }) {
  return (
    <div className="mt-4">
      <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">{title}</h3>
      {children}
    </div>
  );
}

function CriticDetails({ critique }) {
  return (
    <>
      {critique.gaps.length > 0 && (
        <Section title="Gaps">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {critique.gaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </Section>
      )}
      {critique.followUps.length > 0 && (
        <Section title="Follow-up tasks">
          <ul className="space-y-1 text-sm">
            {critique.followUps.map((f) => (
              <li key={f.id}>
                <span className="font-mono text-xs text-muted">{f.id}</span> {f.goal}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function PlannerDetails({ state }) {
  return (
    <>
      <p className="mt-1 text-sm text-muted">
        {state.planned ? `Planned ${state.taskOrder.length} step(s).` : 'Planning…'}
      </p>
      {state.memories.length > 0 && (
        <Section title="Earlier research used">
          <ul className="space-y-1 text-sm">
            {state.memories.map((m) => (
              <li key={m.id}>{m.summary}</li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

// What one step of the run did: its tools, the claims it found, and what it said.
export function NodeDetails({ state, nodeId }) {
  if (!nodeId) {
    return (
      <p className="text-sm text-muted">
        Select a step in the graph to see its tools, claims and result.
      </p>
    );
  }

  const isPlanner = nodeId === 'plan';
  const task = state.tasks[nodeId];
  if (!isPlanner && !task) return null;

  const calls = state.toolCalls.filter((c) => c.taskId === nodeId);
  const claims = state.claims.filter((c) => c.taskId === nodeId);
  const critique = state.critiques.find((c) => c.taskId === nodeId);
  const duration =
    task?.startedAt && task?.endedAt ? formatDuration(task.endedAt - task.startedAt) : null;
  const status = isPlanner ? (state.planned ? 'done' : 'running') : task.status;

  return (
    <Card className="px-4 py-3" aria-label="Step details">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-medium">{agentLabel(isPlanner ? 'planner' : task.agent)}</h2>
        <span className="font-mono text-xs text-muted">{nodeId}</span>
        <Badge tone={TONE[status] ?? 'neutral'}>{status}</Badge>
        {duration && <span className="text-xs text-muted">{duration}</span>}
      </div>
      {task?.goal && <p className="mt-1 text-sm text-muted">{task.goal}</p>}

      {isPlanner && <PlannerDetails state={state} />}
      {task?.summary && (
        <Section title="Result">
          <p className="text-sm">{task.summary}</p>
        </Section>
      )}
      {(task?.error || task?.reason) && (
        <p className="mt-3 text-sm text-bad">{task.error ?? task.reason}</p>
      )}

      {calls.length > 0 && (
        <Section title="Tools used">
          <div className="space-y-2">
            {calls.map((call) => (
              <ToolCallItem key={call.id} call={call} />
            ))}
          </div>
        </Section>
      )}
      {claims.length > 0 && (
        <Section title={`Claims found (${claims.length})`}>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {claims.map((claim) => (
              <li key={claim.id}>{claim.text}</li>
            ))}
          </ul>
        </Section>
      )}
      {critique && <CriticDetails critique={critique} />}
    </Card>
  );
}
