import { cn } from '../../utils/cn.js';
import { Button } from './Button.jsx';
import { Notice } from './Notice.jsx';

const NETWORK_HINT =
  'Check that the server is running. On free hosting it can take up to a minute to wake up.';

export function ErrorState({ error, onRetry, className }) {
  return (
    <div className={cn('space-y-3', className)}>
      <Notice tone="bad">{error.message}</Notice>
      {error.code === 'NETWORK' && <p className="text-xs text-muted">{NETWORK_HINT}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
