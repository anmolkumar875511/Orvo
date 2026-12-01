import { cn } from '../../utils/cn.js';

export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden
      className={cn('animate-pulse rounded-md bg-line/70 motion-reduce:animate-none', className)}
      {...props}
    />
  );
}
