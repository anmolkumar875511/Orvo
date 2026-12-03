import { describe, expect, it } from 'vitest';
import {
  buildSnapshot,
  isValidSnapshotName,
  parseSnapshot,
} from '../src/services/demo/demoSnapshot.js';

const RUN = 'a1b2c3d4e5f6a1b2c3d4e5f6';
const OTHER = 'ffffffffffffffffffffffff';

const run = () => ({
  research: {
    _id: RUN,
    query: 'Does sleep help memory?',
    status: 'done',
    __v: 2,
    createdAt: new Date(0),
  },
  tasks: [{ _id: 'b1b2c3d4e5f6a1b2c3d4e5f6', researchId: RUN, key: 't1', __v: 0 }],
  claims: [{ researchId: RUN, key: 'c1', text: 'x' }],
  sources: [],
  agentRuns: [],
  events: [{ researchId: RUN, seq: 1, type: 'plan:created', ts: new Date(5) }],
});

describe('buildSnapshot', () => {
  it('makes plain JSON, drops __v and keeps ids and dates as strings', () => {
    const snapshot = buildSnapshot({ name: 'demo', ...run() }, new Date(1000));
    expect(snapshot.version).toBe(1);
    expect(snapshot.exportedAt).toBe('1970-01-01T00:00:01.000Z');
    expect(snapshot.research.__v).toBeUndefined();
    expect(snapshot.research.createdAt).toBe('1970-01-01T00:00:00.000Z');
    expect(snapshot.tasks[0].__v).toBeUndefined();
    expect(snapshot.events[0].ts).toBe('1970-01-01T00:00:00.005Z');
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('fills missing collections with empty lists', () => {
    const { research } = run();
    expect(buildSnapshot({ name: 'x', research }).events).toEqual([]);
  });
});

describe('parseSnapshot', () => {
  const good = () => buildSnapshot({ name: 'demo', ...run() });

  it('accepts what buildSnapshot made', () => {
    expect(parseSnapshot(good()).research.query).toBe('Does sleep help memory?');
  });

  it('rejects another version, a bad run id and a missing query', () => {
    expect(() => parseSnapshot({ ...good(), version: 2 })).toThrow();
    expect(() => parseSnapshot({ ...good(), research: { _id: 'nope', query: 'q' } })).toThrow();
    expect(() => parseSnapshot({ ...good(), research: { _id: RUN } })).toThrow();
  });

  it('rejects rows that belong to another run', () => {
    const snapshot = good();
    snapshot.claims[0].researchId = OTHER;
    expect(() => parseSnapshot(snapshot)).toThrow(/claims row from another run/);
  });

  it('rejects rows with no run id', () => {
    const snapshot = good();
    delete snapshot.events[0].researchId;
    expect(() => parseSnapshot(snapshot)).toThrow(/events row/);
  });
});

describe('isValidSnapshotName', () => {
  it('allows safe file names only', () => {
    expect(isValidSnapshotName('1-conflicting-evidence')).toBe(true);
    ['', '../x', 'a/b', 'A', '-a', 'a b', 'x'.repeat(80)].forEach((name) =>
      expect(isValidSnapshotName(name)).toBe(false),
    );
  });
});
