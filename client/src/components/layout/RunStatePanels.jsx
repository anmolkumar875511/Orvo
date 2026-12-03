import { Link } from 'react-router-dom';
import { Button, Card, Notice, Skeleton } from '../ui';

export function WaitingForReport({ progress, onShowActivity }) {
  return (
    <Card className="py-10 text-center">
      <p className="font-medium">Your report is on its way</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
        The agents are researching and checking claims.
        {progress.total > 0 && ` ${progress.finished} of ${progress.total} tasks finished.`}
      </p>
      <Button variant="secondary" size="sm" className="mt-4" onClick={onShowActivity}>
        Watch the activity
      </Button>
    </Card>
  );
}

export function RunFailed({ status, error, onRerun, busy }) {
  const cancelled = status === 'cancelled';
  return (
    <Card className="space-y-3 py-8 text-center">
      <p className="font-medium">
        {cancelled ? 'This run was cancelled' : 'This run did not finish'}
      </p>
      {error?.message && (
        <Notice tone={cancelled ? 'warn' : 'bad'} className="mx-auto max-w-md">
          {error.message}
        </Notice>
      )}
      <Button size="sm" onClick={onRerun} disabled={busy}>
        Run again
      </Button>
    </Card>
  );
}

export function RunMissing() {
  return (
    <Card className="mx-auto max-w-md space-y-3 py-10 text-center">
      <p className="font-medium">We could not find this research</p>
      <p className="text-sm text-muted">It may have been removed, or the link is wrong.</p>
      <Link to="/">
        <Button variant="secondary" size="sm">
          Start a new one
        </Button>
      </Link>
    </Card>
  );
}

export function ReportSkeleton() {
  return (
    <Card role="status" aria-label="Loading report" className="space-y-4 py-6">
      <Skeleton className="h-6 w-2/3" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <div className="space-y-2 pt-2">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    </Card>
  );
}
