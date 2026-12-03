import { Badge } from '../ui';
import { jumpTo } from '../../utils/dom.js';

function RefChips({ label, ids, numberOf, sourceById, tone }) {
  const refs = ids
    .map((id) => ({ id, number: numberOf(id), source: sourceById.get(id) }))
    .filter((r) => r.number);
  if (!refs.length) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted">{label}</span>
      {refs.map(({ id, number, source }) => (
        <button
          key={id}
          type="button"
          onClick={() => jumpTo(`ref-${number}`)}
          className={`rounded-md border px-1.5 py-0.5 text-xs transition-colors hover:border-accent ${
            tone === 'bad' ? 'border-bad/30 text-bad' : 'border-line text-muted'
          }`}
        >
          [{number}] {source?.domain}
        </button>
      ))}
    </div>
  );
}

export function ClaimCard({ claim, tone, numberOf, sourceById }) {
  return (
    <li className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="leading-relaxed">{claim.text}</p>
        <Badge tone={tone} className="shrink-0">
          {Math.round(claim.confidence * 100)}%
        </Badge>
      </div>
      <RefChips
        label="Sources"
        ids={claim.evidence.for}
        numberOf={numberOf}
        sourceById={sourceById}
      />
      <RefChips
        label="Disagree"
        ids={claim.evidence.against}
        numberOf={numberOf}
        sourceById={sourceById}
        tone="bad"
      />
      {claim.notes.length > 0 && <p className="mt-2 text-xs text-muted">{claim.notes.join(' ')}</p>}
    </li>
  );
}
