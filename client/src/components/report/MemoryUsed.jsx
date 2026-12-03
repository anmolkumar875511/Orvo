import { Link } from 'react-router-dom';
import { Card } from '../ui';

export function MemoryUsed({ memories }) {
  if (!memories?.length) return null;

  return (
    <Card className="px-4 py-3">
      <h2 className="text-sm font-medium">Built on earlier research</h2>
      <ul className="mt-2 space-y-3">
        {memories.map((memory) => (
          <li key={memory.id}>
            <Link
              to={`/research/${memory.researchId}`}
              className="text-sm font-medium hover:text-accent"
            >
              {memory.query}
            </Link>
            <p className="mt-0.5 text-xs leading-snug text-muted">{memory.summary}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
