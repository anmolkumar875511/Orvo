import { formatDate } from '../../utils/format.js';
import { Badge, Card } from '../ui';

const isLink = (url) => /^https?:\/\//.test(url);

const scoreTone = (score) => (score >= 0.7 ? 'ok' : score >= 0.5 ? 'accent' : 'warn');

function ScoreBadge({ source }) {
  const parts = [
    ['Credibility', source.credibility],
    ['Relevance', source.relevance],
    ['Freshness', source.freshness],
  ].filter(([, value]) => value != null);

  return (
    <div className="mt-1.5">
      <Badge tone={scoreTone(source.score)}>score {source.score}</Badge>
      {parts.length > 0 && (
        <p className="mt-1 text-[11px] text-muted">
          {parts.map(([label, value]) => `${label} ${value}`).join(' · ')}
        </p>
      )}
    </div>
  );
}

function SourceItem({ number, source }) {
  return (
    <li id={`ref-${number}`} tabIndex={-1} className="-mx-2 flex gap-3 rounded-lg p-2 outline-none">
      <span className="w-5 shrink-0 pt-0.5 font-mono text-xs text-muted">{number}</span>
      <div className="min-w-0 flex-1">
        {isLink(source.url) ? (
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer noopener"
            className="block truncate text-sm font-medium hover:text-accent"
          >
            {source.title}
          </a>
        ) : (
          <span className="block truncate text-sm font-medium">{source.title}</span>
        )}
        <p className="text-xs text-muted">
          {source.domain}
          {source.publishedAt && ` · ${formatDate(source.publishedAt)}`}
        </p>
        {source.snippet && <p className="mt-1 line-clamp-2 text-xs text-muted">{source.snippet}</p>}
        {source.score != null && <ScoreBadge source={source} />}
      </div>
    </li>
  );
}

export function SourcesPanel({ references, isActive }) {
  const { list } = references;

  return (
    <Card className="px-4 py-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-medium">Sources</h2>
        {list.length > 0 && <span className="text-xs text-muted">{list.length}</span>}
      </div>
      {list.length ? (
        <ol className="mt-2 space-y-1">
          {list.map(({ number, source }) => (
            <SourceItem key={source.id} number={number} source={source} />
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-xs text-muted">
          {isActive ? 'Sources appear as the run finishes.' : 'No sources were found.'}
        </p>
      )}
    </Card>
  );
}
