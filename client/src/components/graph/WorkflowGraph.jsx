import { Background, Controls, ReactFlow, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo } from 'react';
import { selectTaskList } from '../../store/runSelectors.js';
import { useUiStore } from '../../store/uiStore.js';
import { agentLabel } from '../../utils/agents.js';
import { buildGraph, layoutGraph } from '../../utils/graph.js';
import { AgentNode } from './AgentNode.jsx';

const nodeTypes = { agent: AgentNode };

// Keeps the whole graph in view as steps appear.
function FitOnChange({ count }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    fitView({ padding: 0.2, duration: 200 });
  }, [count, fitView]);
  return null;
}

export function WorkflowGraph({ state, selectedId, onSelect }) {
  const theme = useUiStore((s) => s.theme);

  const { nodes, edges } = useMemo(() => {
    const tasks = selectTaskList(state);
    const graph = buildGraph({ tasks, planned: state.planned });
    const statusOf = Object.fromEntries(graph.nodes.map((n) => [n.id, n.status]));

    return {
      nodes: layoutGraph(graph).map((n) => ({
        id: n.id,
        type: 'agent',
        position: n.position,
        selected: n.id === selectedId,
        draggable: false,
        data: { label: agentLabel(n.agent), goal: n.goal, status: n.status, taskId: n.id },
      })),
      edges: graph.edges.map((e) => ({
        id: e.id,
        source: e.from,
        target: e.to,
        animated: statusOf[e.to] === 'running',
        style: {
          stroke: e.kind === 'followup' ? 'var(--accent)' : 'var(--muted)',
          strokeDasharray: e.kind === 'followup' ? '6 4' : undefined,
        },
      })),
    };
  }, [state, selectedId]);

  return (
    <div
      role="region"
      aria-label="Workflow graph"
      className="h-[22rem] overflow-hidden sm:h-[26rem] rounded-xl border border-line bg-panel"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        colorMode={theme}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        onNodeClick={(_event, node) => onSelect(node.id)}
        onPaneClick={() => onSelect(null)}
        minZoom={0.3}
        fitView
      >
        <FitOnChange count={nodes.length} />
        <Background gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
