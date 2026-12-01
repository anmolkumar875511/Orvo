import { cn } from '../../utils/cn.js';

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        'h-10 w-full rounded-lg border border-line bg-panel px-3 text-sm text-ink',
        'placeholder:text-muted focus-visible:border-accent',
        className,
      )}
      {...props}
    />
  );
}
