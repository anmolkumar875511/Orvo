import { agentLabel } from '../../utils/agents.js';
import { formatDuration } from '../../utils/format.js';
import { cn } from '../../utils/cn.js';
import { ToolCallItem } from './ToolCallItem.jsx';

const TONE = { neutral: 'bg-muted/50', ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad' };

function FeedRow({ item, startedAt }) {
  const elapsed = formatDuration(Math.max(0, item.ts - startedAt));

  return (
    <li className="flex gap-3 animate-fade-in">
      <div className="flex flex-col items-center pt-1.5">
        <span className={cn('size-2 rounded-full', TONE[item.tone])} />
        <span className="mt-1 w-px flex-1 bg-line" />
      </div>
      <div className="min-w-0 flex-1 pb-5">
        {item.kind === 'tool' ? (
          <>
            <p className="mb-1.5 text-xs text-muted">{agentLabel(item.agent)} used a tool</p>
            <ToolCallItem call={item.call} />
          </>
        ) : (
          <>
            <p className="text-sm font-medium">{item.title}</p>
            {item.detail && <p className="mt-0.5 text-sm text-muted">{item.detail}</p>}
          </>
        )}
        <p className="mt-1 font-mono text-[11px] text-muted">+{elapsed}</p>
      </div>
    </li>
  );
}

export function EventTimeline({ feed }) {
  if (!feed.length) {
    return <p className="py-8 text-sm text-muted">Waiting for the first event…</p>;
  }
  const startedAt = feed[0].ts;

  return (
    <div>
      <p className="mb-4 text-xs text-muted">Latest first</p>
      <ol aria-live="polite">
        {[...feed].reverse().map((item) => (
          <FeedRow key={item.id} item={item} startedAt={startedAt} />
        ))}
      </ol>
    </div>
  );
}
