import { cn } from '../../utils/cn.js';

const tones = {
  bad: 'border-bad/30 bg-bad/5 text-bad',
  warn: 'border-warn/30 bg-warn/5 text-warn',
  neutral: 'border-line bg-panel text-muted',
};

export function Notice({ tone = 'neutral', className, children, ...props }) {
  return (
    <p
      role={tone === 'bad' ? 'alert' : 'status'}
      className={cn('rounded-lg border px-3 py-2 text-sm', tones[tone], className)}
      {...props}
    >
      {children}
    </p>
  );
}
