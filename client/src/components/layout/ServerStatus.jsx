import { API_URL } from '../../api/http.js';
import { useHealth } from '../../hooks/useHealth.js';
import { Badge, Card, Skeleton } from '../ui';

export function ServerStatus() {
  const { data, isPending, isError, error } = useHealth();

  return (
    <Card className="max-w-md">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Server</h2>
        {isPending && <Skeleton className="h-5 w-20" />}
        {isError && (
          <Badge tone="bad" dot>
            Offline
          </Badge>
        )}
        {data && (
          <Badge tone="ok" dot>
            Connected
          </Badge>
        )}
      </div>
      <p className="mt-3 truncate font-mono text-xs text-muted">{API_URL}</p>
      {isError && (
        <p className="mt-2 text-sm text-bad">{error.message}. Start the server and refresh.</p>
      )}
    </Card>
  );
}
