import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useHistory } from '../hooks/useHistory.js';
import { timeAgo } from '../utils/format.js';

const STATUS = {
  planning: { label: 'Running', tone: 'accent' },
  running: { label: 'Running', tone: 'accent' },
  critiquing: { label: 'Running', tone: 'accent' },
  done: { label: 'Done', tone: 'ok' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'warn' },
};

function HistoryRow({ item }) {
  const status = STATUS[item.status] ?? STATUS.running;
  return (
    <li>
      <Link
        to={`/research/${item.id}`}
        className="flex items-start justify-between gap-4 rounded-xl border border-line bg-panel p-4 transition-colors hover:border-accent"
      >
        <div className="min-w-0">
          <p className="truncate font-medium">{item.title ?? item.query}</p>
          {item.title && <p className="mt-0.5 truncate text-sm text-muted">{item.query}</p>}
          <p className="mt-1 text-xs text-muted">{timeAgo(item.createdAt)}</p>
        </div>
        <Badge tone={status.tone} dot className="shrink-0">
          {status.label}
        </Badge>
      </Link>
    </li>
  );
}

export default function History() {
  const { data, isPending, error, refetch } = useHistory();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="History"
        description="Your past research. Open one to see its report and how it was made."
      />

      {isPending && (
        <div className="space-y-3" aria-label="Loading history">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-[74px] rounded-xl" />
          ))}
        </div>
      )}

      {error && <ErrorState error={error} onRetry={refetch} />}

      {data?.length === 0 && (
        <EmptyState
          title="No research yet"
          description="Your first question will show up here."
          action={
            <Link to="/">
              <Button size="sm">Ask something</Button>
            </Link>
          }
        />
      )}

      {data?.length > 0 && (
        <ul className="space-y-3">
          {data.map((item) => (
            <HistoryRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}
