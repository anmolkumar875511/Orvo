import { createElement } from 'react';
import { vi } from 'vitest';

// A stand-in for React Flow, which needs a real browser layout engine.
// It draws each node with the real node component and exposes the edges as data.
export const reactFlowStub = {
  ReactFlow: ({ nodes, edges, nodeTypes, onNodeClick, onPaneClick, children }) => (
    <div data-testid="flow" onClick={onPaneClick}>
      {nodes.map((node) => (
        <div
          key={node.id}
          data-testid={`node-${node.id}`}
          data-selected={String(Boolean(node.selected))}
          onClick={(event) => {
            event.stopPropagation();
            onNodeClick?.(event, node);
          }}
        >
          {createElement(nodeTypes[node.type], {
            id: node.id,
            data: node.data,
            selected: node.selected,
          })}
        </div>
      ))}
      <ul>
        {edges.map((edge) => (
          <li
            key={edge.id}
            data-testid={`edge-${edge.id}`}
            data-dashed={String(Boolean(edge.style?.strokeDasharray))}
            data-animated={String(Boolean(edge.animated))}
          />
        ))}
      </ul>
      {children}
    </div>
  ),
  Background: () => null,
  Controls: () => null,
  Handle: () => null,
  Position: { Left: 'left', Right: 'right' },
  useReactFlow: () => ({ fitView: vi.fn() }),
};
