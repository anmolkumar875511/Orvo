export const NODE_SIZE = { width: 224, height: 88 };
const COLUMN = 280;
const ROW = 112;

const PLAN_NODE = { id: 'plan', agent: 'planner', goal: 'Plan the research' };

// Tasks become nodes. Edges are the real dependencies. A follow-up task also gets a dashed
// edge from the Critic task that asked for it. Tasks with no parent hang off the Planner.
export const buildGraph = ({ tasks, planned }) => {
  const nodes = [
    { ...PLAN_NODE, status: planned ? 'done' : 'running', round: 1 },
    ...tasks.map((t) => ({
      id: t.id,
      agent: t.agent,
      goal: t.goal,
      status: t.status,
      round: t.round ?? 1,
    })),
  ];
  const known = new Set(nodes.map((n) => n.id));

  const edges = [];
  for (const task of tasks) {
    const deps = (task.dependsOn ?? []).filter((d) => known.has(d));
    // Only tasks that declare no parent hang on the planner. A task waiting for tasks that
    // have not appeared yet gets its links when they do.
    const isRoot = !task.dependsOn?.length && !task.spawnedBy;
    if (isRoot) edges.push({ from: 'plan', to: task.id, kind: 'dependency' });
    deps.forEach((from) => edges.push({ from, to: task.id, kind: 'dependency' }));
    if (task.spawnedBy && known.has(task.spawnedBy)) {
      edges.push({ from: task.spawnedBy, to: task.id, kind: 'followup' });
    }
  }
  return { nodes, edges: edges.map((e) => ({ ...e, id: `${e.from}->${e.to}` })) };
};

// Columns by longest path from the start, rows spread around the middle of each column.
export const layoutGraph = ({ nodes, edges }) => {
  const parents = new Map(nodes.map((n) => [n.id, []]));
  edges.forEach((e) => parents.get(e.to)?.push(e.from));

  const depth = new Map();
  const visiting = new Set();
  const depthOf = (id) => {
    if (depth.has(id)) return depth.get(id);
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const value = Math.max(-1, ...parents.get(id).map(depthOf)) + 1;
    visiting.delete(id);
    depth.set(id, value);
    return value;
  };
  nodes.forEach((n) => depthOf(n.id));

  const columns = new Map();
  nodes.forEach((n) => {
    const column = depth.get(n.id);
    columns.set(column, [...(columns.get(column) ?? []), n.id]);
  });

  const position = new Map();
  columns.forEach((ids, column) => {
    ids.forEach((id, row) =>
      position.set(id, { x: column * COLUMN, y: (row - (ids.length - 1) / 2) * ROW }),
    );
  });
  return nodes.map((n) => ({ ...n, position: position.get(n.id) }));
};
