import { cn } from '../../utils/cn.js';
import { Card } from './Card.jsx';

export function EmptyState({ title, description, action, className }) {
  return (
    <Card className={cn('space-y-3 py-10 text-center', className)}>
      <p className="font-medium">{title}</p>
      {description && <p className="mx-auto max-w-sm text-sm text-muted">{description}</p>}
      {action}
    </Card>
  );
}
