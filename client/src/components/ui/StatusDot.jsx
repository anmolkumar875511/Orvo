import { cn } from '../../utils/cn.js';

const tones = {
  idle: 'bg-line',
  pending: 'bg-line',
  waiting: 'bg-warn/60',
  running: 'bg-accent',
  done: 'bg-ok',
  failed: 'bg-bad',
  skipped: 'bg-muted/50',
};

export function StatusDot({ status = 'idle', className }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-2 shrink-0 rounded-full',
        tones[status] ?? tones.idle,
        status === 'running' && 'animate-pulse motion-reduce:animate-none',
        className,
      )}
    />
  );
}
