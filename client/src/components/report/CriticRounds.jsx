import { Badge } from '../ui';

const TONE = { done: 'ok', failed: 'bad', skipped: 'warn', running: 'accent', pending: 'neutral' };

function List({ title, children }) {
  return (
    <div className="mt-3">
      <h4 className="mb-1 text-xs font-medium text-muted">{title}</h4>
      {children}
    </div>
  );
}

function Round({ round, claimText }) {
  const empty =
    !round.gaps.length &&
    !round.conflicts.length &&
    !round.weakClaims.length &&
    !round.followUps.length;

  return (
    <li className="rounded-xl border border-line bg-panel p-4">
      <p className="text-sm font-medium">Round {round.round}</p>
      {empty && <p className="mt-1 text-sm text-muted">No serious issues found.</p>}

      {round.gaps.length > 0 && (
        <List title="Gaps">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {round.gaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </List>
      )}
      {round.conflicts.length > 0 && (
        <List title="Conflicts">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {round.conflicts.map((c) => (
              <li key={c.description}>{c.description}</li>
            ))}
          </ul>
        </List>
      )}
      {round.weakClaims.length > 0 && (
        <List title="Weak claims">
          <ul className="space-y-1 text-sm">
            {round.weakClaims.map((w) => (
              <li key={w.claimId}>
                <span className="text-muted">“{claimText(w.claimId)}”</span> {w.reason}
              </li>
            ))}
          </ul>
        </List>
      )}
      {round.followUps.length > 0 && (
        <List title="Extra research it asked for">
          <ul className="space-y-1.5 text-sm">
            {round.followUps.map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-3">
                <span>{f.goal}</span>
                <Badge tone={TONE[f.status] ?? 'neutral'} className="shrink-0">
                  {f.status}
                </Badge>
              </li>
            ))}
          </ul>
        </List>
      )}
    </li>
  );
}

export function CriticRounds({ rounds, claimText }) {
  if (!rounds.length) return null;

  return (
    <section aria-labelledby="critic-review">
      <h3 id="critic-review" className="mb-1 text-sm font-medium">
        How the Critic challenged this
      </h3>
      <p className="mb-3 text-xs text-muted">
        After the first pass, the Critic looked for gaps and weak claims and sent the team back for
        more.
      </p>
      <ol className="space-y-3">
        {rounds.map((round) => (
          <Round key={round.round} round={round} claimText={claimText} />
        ))}
      </ol>
    </section>
  );
}
