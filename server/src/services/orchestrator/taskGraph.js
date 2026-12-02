// Returns an error message, or null when the task list is a valid DAG.
export const validateTaskGraph = (tasks) => {
  const ids = new Set();
  for (const task of tasks) {
    if (ids.has(task.id)) return `Duplicate task id: ${task.id}`;
    ids.add(task.id);
  }

  for (const task of tasks) {
    for (const dep of task.dependsOn ?? []) {
      if (dep === task.id) return `Task ${task.id} depends on itself`;
      if (!ids.has(dep)) return `Task ${task.id} depends on unknown task ${dep}`;
    }
  }

  const waiting = new Map(tasks.map((t) => [t.id, new Set(t.dependsOn ?? [])]));
  const ready = [...waiting].filter(([, deps]) => deps.size === 0).map(([id]) => id);
  let done = 0;

  while (ready.length) {
    const id = ready.pop();
    done += 1;
    for (const [other, deps] of waiting) {
      if (deps.delete(id) && deps.size === 0) ready.push(other);
    }
  }

  if (done < tasks.length) {
    const stuck = [...waiting].filter(([, deps]) => deps.size > 0).map(([id]) => id);
    return `Task graph has a cycle involving: ${stuck.join(', ')}`;
  }
  return null;
};

const TERMINAL = new Set(['done', 'failed', 'skipped']);

// Which pending tasks can start now, and which must be skipped.
// A task waits until all its dependencies are finished. It runs if it has no dependencies or
// at least one dependency succeeded. If every dependency failed or was skipped, it is skipped.
export const nextBatch = (tasks, statusOf) => {
  const ready = [];
  const skip = [];

  for (const task of tasks) {
    if (statusOf(task.id) !== 'pending') continue;
    const deps = task.dependsOn ?? [];
    const states = deps.map(statusOf);
    if (!states.every((state) => TERMINAL.has(state))) continue;
    if (deps.length && !states.includes('done')) skip.push(task);
    else ready.push(task);
  }
  return { ready, skip };
};
