import { describe, expect, it } from 'vitest';
import { nextBatch } from '../src/services/orchestrator/taskGraph.js';

const t = (id, dependsOn = []) => ({ id, dependsOn });
const batch = (tasks, states) => {
  const { ready, skip } = nextBatch(tasks, (id) => states[id]);
  return { ready: ready.map((x) => x.id), skip: skip.map((x) => x.id) };
};

describe('nextBatch', () => {
  const tasks = [t('a'), t('b'), t('c', ['a', 'b'])];

  it('starts every task without dependencies at once', () => {
    expect(batch(tasks, { a: 'pending', b: 'pending', c: 'pending' })).toEqual({
      ready: ['a', 'b'],
      skip: [],
    });
  });

  it('waits until all dependencies have finished', () => {
    expect(batch(tasks, { a: 'done', b: 'running', c: 'pending' })).toEqual({
      ready: [],
      skip: [],
    });
    expect(batch(tasks, { a: 'done', b: 'done', c: 'pending' }).ready).toEqual(['c']);
  });

  it('does not repeat tasks that already started or finished', () => {
    expect(batch(tasks, { a: 'running', b: 'done', c: 'pending' }).ready).toEqual([]);
  });

  it('still runs a task when only some dependencies failed', () => {
    expect(batch(tasks, { a: 'failed', b: 'done', c: 'pending' }).ready).toEqual(['c']);
  });

  it('skips a task when every dependency failed or was skipped', () => {
    expect(batch(tasks, { a: 'failed', b: 'skipped', c: 'pending' })).toEqual({
      ready: [],
      skip: ['c'],
    });
  });

  it('walks a chain in order, with skips passing down', () => {
    const chain = [t('a'), t('b', ['a']), t('c', ['b'])];
    const states = { a: 'pending', b: 'pending', c: 'pending' };
    expect(batch(chain, states).ready).toEqual(['a']);
    states.a = 'failed';
    expect(batch(chain, states).skip).toEqual(['b']);
    states.b = 'skipped';
    expect(batch(chain, states).skip).toEqual(['c']);
  });
});
