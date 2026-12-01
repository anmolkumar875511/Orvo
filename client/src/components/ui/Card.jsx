import { cn } from '../../utils/cn.js';

export function Card({ as: Tag = 'div', className, ...props }) {
  return <Tag className={cn('rounded-xl border border-line bg-panel p-5', className)} {...props} />;
}
