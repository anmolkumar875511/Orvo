import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useDeleteMemory, useMemories } from '../hooks/useMemories.js';
import { timeAgo } from '../utils/format.js';

function MemoryRow({ memory, onDelete, deleting }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium">{memory.query}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">{memory.summary}</p>
          {memory.topics.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {memory.topics.map((topic) => (
                <Badge key={topic}>{topic}</Badge>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-muted">
            {timeAgo(memory.createdAt)} ·{' '}
            <Link to={`/research/${memory.researchId}`} className="text-accent hover:underline">
              Open the research
            </Link>
          </p>
        </div>
        {confirming ? (
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              Keep
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onDelete(memory.id)}
              disabled={deleting}
            >
              Forget
            </Button>
          </div>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
            Forget
          </Button>
        )}
      </div>
    </li>
  );
}

export default function Memory() {
  const { data, isPending, error, refetch } = useMemories();
  const remove = useDeleteMemory();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Memory"
        description="What Orvo remembers from past research. Related memories guide new questions, and you can remove any of them."
      />

      {isPending && <Skeleton className="h-32 rounded-xl" aria-label="Loading memory" />}
      {error && <ErrorState error={error} onRetry={refetch} />}

      {data?.length === 0 && (
        <EmptyState
          title="Nothing remembered yet"
          description="A short summary is saved after each finished research."
          action={
            <Link to="/">
              <Button size="sm">Ask something</Button>
            </Link>
          }
        />
      )}

      {data?.length > 0 && (
        <Card className="px-5 py-1">
          <ul className="divide-y divide-line">
            {data.map((memory) => (
              <MemoryRow
                key={memory.id}
                memory={memory}
                onDelete={(id) => remove.mutate(id)}
                deleting={remove.isPending}
              />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
