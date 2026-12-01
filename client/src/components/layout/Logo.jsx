import { cn } from '../../utils/cn.js';

export function Logo({ className }) {
  return (
    <span
      role="img"
      aria-label="orvo"
      className={cn('inline-flex items-baseline text-xl font-semibold tracking-tight', className)}
    >
      <span aria-hidden>orv</span>
      <span aria-hidden className="relative">
        o
        <span className="absolute -right-[3px] top-[0.32em] size-[5px] rounded-full bg-accent" />
      </span>
    </span>
  );
}
