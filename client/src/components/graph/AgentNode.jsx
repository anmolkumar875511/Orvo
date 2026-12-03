import { Handle, Position } from '@xyflow/react';
import { cn } from '../../utils/cn.js';
import { StatusDot } from '../ui';

const BORDER = {
  running: 'border-accent',
  done: 'border-ok/50',
  failed: 'border-bad/60',
  skipped: 'border-line opacity-60',
  pending: 'border-dashed border-line',
};

const handle = '!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-muted/60';

// One step of the run: who did it, what for, and how it went.
export function AgentNode({ data, selected }) {
  return (
    <div
      data-status={data.status}
      className={cn(
        'w-56 rounded-xl border bg-panel px-3 py-2.5 text-left',
        BORDER[data.status] ?? BORDER.pending,
        selected && 'ring-2 ring-accent ring-offset-2 ring-offset-canvas',
      )}
    >
      <Handle type="target" position={Position.Left} className={handle} />
      <div className="flex items-center gap-2">
        <StatusDot status={data.status} />
        <span className="text-sm font-medium">{data.label}</span>
        <span className="sr-only">{data.status}</span>
        <span className="ml-auto font-mono text-[11px] text-muted">{data.taskId}</span>
      </div>
      <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted">{data.goal}</p>
      <Handle type="source" position={Position.Right} className={handle} />
    </div>
  );
}
