import { Badge, Button, Skeleton } from '../ui';

const STATUS = {
  planning: { label: 'Planning', tone: 'accent' },
  running: { label: 'Running', tone: 'accent' },
  done: { label: 'Done', tone: 'ok' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'warn' },
};

const CONNECTION_HINT = {
  reconnecting: 'Reconnecting to the live stream…',
  error: 'Lost the live stream. Refresh to try again.',
};

export function RunHeader({
  query,
  status,
  isActive,
  connection,
  progress,
  onCancel,
  onRerun,
  busy,
}) {
  const badge = STATUS[status] ?? STATUS.running;

  return (
    <header className="mb-6 space-y-3 sm:mb-8">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={badge.tone} dot>
          {badge.label}
        </Badge>
        {progress.total > 0 && (
          <span className="text-xs text-muted">
            {progress.finished} of {progress.total} tasks
          </span>
        )}
        {isActive && CONNECTION_HINT[connection] && (
          <span className="text-xs text-warn">{CONNECTION_HINT[connection]}</span>
        )}
        <div className="ml-auto flex gap-2">
          {isActive ? (
            <Button variant="secondary" size="sm" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={onRerun} disabled={busy}>
              Run again
            </Button>
          )}
        </div>
      </div>
      {query ? (
        <h1 className="max-w-3xl break-words text-xl font-semibold leading-snug tracking-tight sm:text-2xl">
          {query}
        </h1>
      ) : (
        <Skeleton className="h-8 w-2/3" />
      )}
    </header>
  );
}
