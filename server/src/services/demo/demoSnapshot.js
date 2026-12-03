import { z } from 'zod';

export const SNAPSHOT_VERSION = 1;
export const SNAPSHOT_KEYS = ['tasks', 'claims', 'sources', 'agentRuns', 'events'];

const OBJECT_ID = /^[a-f\d]{24}$/i;
const rows = z.array(z.looseObject({ _id: z.string().regex(OBJECT_ID).optional() }));

const snapshotSchema = z.object({
  version: z.literal(SNAPSHOT_VERSION),
  name: z.string().min(1),
  exportedAt: z.string(),
  research: z.looseObject({ _id: z.string().regex(OBJECT_ID), query: z.string().min(1) }),
  tasks: rows,
  claims: rows,
  sources: rows,
  agentRuns: rows,
  events: rows,
});

// JSON round trip turns ObjectIds and Dates into strings and drops undefined fields.
const plain = (value) => JSON.parse(JSON.stringify(value));

const stripVersionKey = ({ __v: _v, ...rest }) => rest;

export const buildSnapshot = ({ name, research, ...parts }, now = new Date()) => ({
  version: SNAPSHOT_VERSION,
  name,
  exportedAt: now.toISOString(),
  research: stripVersionKey(plain(research)),
  ...Object.fromEntries(
    SNAPSHOT_KEYS.map((key) => [key, plain(parts[key] ?? []).map(stripVersionKey)]),
  ),
});

// Checks the file is a snapshot and that every row belongs to the run inside it, so a mixed-up
// file cannot write into another run.
export const parseSnapshot = (input) => {
  const snapshot = snapshotSchema.parse(input);
  const runId = snapshot.research._id.toLowerCase();

  for (const key of SNAPSHOT_KEYS) {
    const stray = snapshot[key].find((row) => String(row.researchId ?? '').toLowerCase() !== runId);
    if (stray) throw new Error(`Snapshot "${snapshot.name}" has a ${key} row from another run`);
  }
  return snapshot;
};

export const snapshotFileName = (name) => `${name}.json`;
export const isValidSnapshotName = (name) => /^[a-z0-9][a-z0-9-]{0,60}$/.test(name);
