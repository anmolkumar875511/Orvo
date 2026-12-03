import { Button } from '../ui';

export function ReplayBar({ total, value, playing, onChange, onToggle }) {
  const label = playing ? 'Pause' : value >= total ? 'Replay' : 'Play';

  return (
    <div className="flex items-center gap-3">
      <Button variant="secondary" size="sm" onClick={onToggle} className="w-20">
        {label}
      </Button>
      <input
        type="range"
        min={0}
        max={total}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label="Replay position"
        className="min-w-0 flex-1 accent-accent"
      />
      <span className="w-16 text-right font-mono text-xs text-muted">
        {value}/{total}
      </span>
    </div>
  );
}
