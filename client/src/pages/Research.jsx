import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AgentStatusBar } from '../components/agents/AgentStatusBar.jsx';
import { TaskList } from '../components/agents/TaskList.jsx';
import { RunHeader } from '../components/layout/RunHeader.jsx';
import {
  ReportSkeleton,
  RunFailed,
  RunMissing,
  WaitingForReport,
} from '../components/layout/RunStatePanels.jsx';
import { GraphTab } from '../components/graph/GraphTab.jsx';
import { FinalReport } from '../components/report/FinalReport.jsx';
import { MemoryUsed } from '../components/report/MemoryUsed.jsx';
import { SourcesPanel } from '../components/report/SourcesPanel.jsx';
import { EventTimeline } from '../components/timeline/EventTimeline.jsx';
import { Notice, Tabs } from '../components/ui';
import { useCancelRun, useRerun } from '../hooks/useRunActions.js';
import { useRunView } from '../hooks/useRunView.js';
import { buildReferences } from '../utils/references.js';

const TABS = [
  { id: 'report', label: 'Report' },
  { id: 'activity', label: 'Activity' },
  { id: 'graph', label: 'Graph' },
];

function Workspace({ id }) {
  const navigate = useNavigate();
  const run = useRunView(id);
  const cancel = useCancelRun(id);
  const rerun = useRerun(id);
  const [picked, setPicked] = useState(null);

  // Show the report as soon as there is one, unless the reader chose a tab.
  const tab = picked ?? (run.report ? 'report' : 'activity');

  const references = useMemo(
    () =>
      run.report
        ? buildReferences({ answer: run.report.answer, sources: run.report.sources })
        : buildReferences({ sources: run.savedSources }),
    [run.report, run.savedSources],
  );

  if (run.notFound) return <RunMissing />;

  const rerunNow = () =>
    rerun.mutate(undefined, { onSuccess: ({ id: nextId }) => navigate(`/research/${nextId}`) });
  const busy = cancel.isPending || rerun.isPending;

  return (
    <>
      <RunHeader
        query={run.query}
        status={run.status}
        isActive={run.isActive}
        connection={run.connection}
        progress={run.progress}
        onCancel={() => cancel.mutate()}
        onRerun={rerunNow}
        busy={busy}
      />
      {run.loadError && (
        <Notice tone="bad" className="mb-6">
          {run.loadError.message}
        </Notice>
      )}

      <div className="grid gap-6 sm:gap-8 lg:grid-cols-[17rem_minmax(0,1fr)_19rem]">
        <aside className="order-2 space-y-4 lg:order-none lg:sticky lg:top-6 lg:self-start">
          <AgentStatusBar agents={run.agents} />
          <TaskList tasks={run.tasks} progress={run.progress} />
          <MemoryUsed memories={run.memories} />
        </aside>

        <section className="order-1 min-w-0 lg:order-none">
          <Tabs tabs={TABS} value={tab} onChange={setPicked} className="mb-6" />
          <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'activity' && <EventTimeline feed={run.feed} />}
            {tab === 'graph' && <GraphTab live={run.live} isActive={run.isActive} />}
            {tab === 'report' &&
              (run.report ? (
                <FinalReport report={run.report} references={references} />
              ) : run.isLoading ? (
                <ReportSkeleton />
              ) : run.isActive ? (
                <WaitingForReport
                  progress={run.progress}
                  onShowActivity={() => setPicked('activity')}
                />
              ) : (
                <RunFailed status={run.status} error={run.error} onRerun={rerunNow} busy={busy} />
              ))}
          </div>
        </section>

        <aside className="order-3 lg:order-none lg:sticky lg:top-6 lg:self-start">
          <SourcesPanel references={references} isActive={run.isActive} />
        </aside>
      </div>
    </>
  );
}

// Keyed by id, so opening another run starts with clean state.
export default function Research() {
  const { id } = useParams();
  return <Workspace key={id} id={id} />;
}
