import { EXAMPLE_QUERIES } from '../../utils/query.js';

export function ExampleQueries({ onPick }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">Try one</p>
      <ul className="grid gap-2 sm:grid-cols-3">
        {EXAMPLE_QUERIES.map(({ label, query }) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => onPick(query)}
              className="h-full w-full rounded-xl border border-line bg-panel p-3 text-left transition-colors hover:border-accent"
            >
              <span className="block text-xs font-medium text-accent">{label}</span>
              <span className="mt-1 line-clamp-3 block text-sm text-muted">{query}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
