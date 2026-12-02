const OBJECT_ID = /^[a-f\d]{24}$/i;

// Past events of a run: from memory while the server still has them, else from the database.
export const createEventHistory = ({ bus, repo }) => ({
  async replay(runId, afterId = 0) {
    const local = bus.replay(runId, afterId);
    if (local.length || !OBJECT_ID.test(runId)) return local;

    const rows = await repo.listEvents(runId, afterId);
    return rows.map((row) => ({
      id: row.seq,
      runId,
      type: row.type,
      agent: row.agent,
      payload: row.payload,
      ts: new Date(row.ts).getTime(),
    }));
  },
});
