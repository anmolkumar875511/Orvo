import { StatusDot } from '../ui';
import { ClaimCard } from './ClaimCard.jsx';

const GROUPS = [
  {
    key: 'verified',
    label: 'Verified',
    hint: 'Backed by two or more independent sources',
    dot: 'done',
    tone: 'ok',
  },
  {
    key: 'conflicting',
    label: 'Sources disagree',
    hint: 'Credible sources point different ways',
    dot: 'failed',
    tone: 'bad',
  },
  {
    key: 'uncertain',
    label: 'Uncertain',
    hint: 'One source, or not enough evidence',
    dot: 'waiting',
    tone: 'warn',
  },
];

export function ClaimSections({ sections, numberOf, sourceById }) {
  return (
    <div className="space-y-8">
      {GROUPS.filter((g) => sections[g.key]?.length).map((group) => (
        <section key={group.key} aria-labelledby={`claims-${group.key}`}>
          <div className="mb-3 flex items-baseline gap-2">
            <StatusDot status={group.dot} className="self-center" />
            <h3 id={`claims-${group.key}`} className="text-sm font-medium">
              {group.label} <span className="text-muted">({sections[group.key].length})</span>
            </h3>
            <span className="hidden text-xs text-muted sm:inline">{group.hint}</span>
          </div>
          <ul className="space-y-3">
            {sections[group.key].map((claim) => (
              <ClaimCard
                key={claim.id}
                claim={claim}
                tone={group.tone}
                numberOf={numberOf}
                sourceById={sourceById}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
