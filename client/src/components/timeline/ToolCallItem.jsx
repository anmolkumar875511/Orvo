import { describeToolInput } from '../../utils/feed.js';
import { StatusDot } from '../ui';

export function ToolCallItem({ call }) {
  if (!call) return null;
  return (
    <div className="rounded-lg border border-line bg-canvas px-3 py-2">
      <div className="flex items-center gap-2">
        <StatusDot status={call.status} />
        <span className="font-mono text-xs font-medium">{call.tool}</span>
        <span className="truncate font-mono text-xs text-muted">
          {describeToolInput(call.tool, call.input)}
        </span>
      </div>
      {call.summary && <p className="mt-1 pl-4 text-xs text-muted">{call.summary}</p>}
      {call.error && <p className="mt-1 pl-4 text-xs text-bad">{call.error}</p>}
    </div>
  );
}
