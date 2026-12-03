import { useEffect, useMemo, useState } from 'react';
import { replayState } from '../../store/runReplay.js';
import { NodeDetails } from './NodeDetails.jsx';
import { ReplayBar } from './ReplayBar.jsx';
import { WorkflowGraph } from './WorkflowGraph.jsx';

const STEP_MS = 450;

// The graph updates live while the run is going. When it is over, the reader can scrub or
// play it back event by event.
export function GraphTab({ live, isActive }) {
  const [step, setStep] = useState(null); // null = the latest state
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState(null);

  const total = live.events.length;
  const value = step ?? total;
  const running = playing && value < total;
  const view = useMemo(
    () => (step === null ? live : replayState(live.events, step, live.runId)),
    [live, step],
  );

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setStep((prev) => Math.min((prev ?? 0) + 1, total)), STEP_MS);
    return () => clearInterval(timer);
  }, [running, total]);

  const toggle = () => {
    if (running) {
      setPlaying(false);
      return;
    }
    if (value >= total) setStep(0);
    setPlaying(true);
  };

  return (
    <div className="space-y-4">
      <WorkflowGraph state={view} selectedId={selected} onSelect={setSelected} />
      {!isActive && total > 0 && (
        <ReplayBar
          total={total}
          value={value}
          playing={running}
          onChange={(next) => {
            setPlaying(false);
            setStep(next);
          }}
          onToggle={toggle}
        />
      )}
      <NodeDetails state={view} nodeId={selected} />
    </div>
  );
}
