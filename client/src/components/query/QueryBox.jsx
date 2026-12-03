import { Button, Notice } from '../ui';
import { QUERY_LIMITS, validateQuery } from '../../utils/query.js';

export function QueryBox({ value, onChange, onSubmit, pending = false, error = null }) {
  const invalid = validateQuery(value);
  const length = value.trim().length;

  const submit = () => {
    if (!invalid && !pending) onSubmit(value.trim());
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="space-y-3"
    >
      <div className="rounded-2xl border border-line bg-panel p-3 transition-colors focus-within:border-accent">
        <label htmlFor="query" className="sr-only">
          Your question
        </label>
        <textarea
          id="query"
          rows={3}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') submit();
          }}
          placeholder="Ask a question that needs real evidence…"
          className="w-full resize-none bg-transparent px-1 text-base leading-relaxed outline-none placeholder:text-muted"
        />
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-muted">
            {length}/{QUERY_LIMITS.max} · Ctrl+Enter to start
          </span>
          <Button type="submit" disabled={Boolean(invalid) || pending}>
            {pending ? 'Starting…' : 'Research'}
          </Button>
        </div>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
    </form>
  );
}
