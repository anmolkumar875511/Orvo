import { agentLabel } from './agents.js';

const clip = (text = '', max = 140) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export const describeToolInput = (tool, input = {}) =>
  clip(input.query ?? input.expression ?? JSON.stringify(input), 120);

// Turns raw events into rows for the activity feed (oldest first).
// tool:called and tool:result become one row that shows the call's current state.
export const toFeed = ({ events, toolCalls }) => {
  const calls = new Map(toolCalls.map((c) => [c.id, c]));
  const items = [];

  for (const event of events) {
    const { id, type, agent, payload = {}, ts } = event;
    const base = { id, ts, agent, tone: 'neutral' };

    switch (type) {
      case 'plan:created':
        items.push({ ...base, kind: 'plan', title: `Plan ready: ${payload.tasks.length} task(s)` });
        break;
      case 'task:started':
        items.push({
          ...base,
          kind: 'task',
          title: `${agentLabel(agent)} started ${payload.taskId}`,
          detail: payload.goal,
        });
        break;
      case 'tool:called':
        items.push({ ...base, kind: 'tool', call: calls.get(id) });
        break;
      case 'claim:added':
        items.push({ ...base, kind: 'claim', title: 'Claim found', detail: payload.text });
        break;
      case 'task:done': {
        const failed = payload.status === 'failed';
        const skipped = payload.status === 'skipped';
        items.push({
          ...base,
          kind: 'task',
          tone: failed ? 'bad' : skipped ? 'warn' : 'ok',
          title: `${payload.taskId} ${failed ? 'failed' : skipped ? 'skipped' : 'done'}`,
          detail: payload.error ?? payload.reason ?? payload.summary,
        });
        break;
      }
      case 'factcheck:result':
        items.push({
          ...base,
          kind: 'factcheck',
          title: 'Fact check finished',
          detail: `${payload.verified} verified, ${payload.conflicting} conflicting, ${payload.uncertain} uncertain`,
        });
        break;
      case 'round:started':
        items.push({ ...base, kind: 'round', title: `Round ${payload.round} started` });
        break;
      case 'critic:challenge': {
        const { gaps = [], conflicts = [], weakClaims = [], followUps = [] } = payload;
        const issues = gaps.length + conflicts.length + weakClaims.length;
        const more = followUps.length;
        items.push({
          ...base,
          kind: 'critic',
          tone: more ? 'warn' : 'ok',
          title: more
            ? `Critic asked for ${more} follow-up task(s)`
            : 'Critic found nothing serious',
          detail: [issues ? `${issues} issue(s) raised` : null, ...followUps.map((f) => f.goal)]
            .filter(Boolean)
            .join(' · '),
        });
        break;
      }
      case 'report:ready':
        items.push({
          ...base,
          kind: 'report',
          tone: 'ok',
          title: 'Report ready',
          detail: payload.title,
        });
        break;
      case 'run:failed':
        items.push({
          ...base,
          kind: 'error',
          tone: 'bad',
          title: payload.cancelled ? 'Run cancelled' : 'Run failed',
          detail: payload.error,
        });
        break;
      default:
        break;
    }
  }
  return items;
};
