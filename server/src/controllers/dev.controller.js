import { playFakeRun } from '../services/orchestrator/fakeRun.js';

export const startFakeRun = (req, res) => {
  const { id } = req.validated.params;
  playFakeRun(id);
  res.status(202).json({ id, status: 'playing' });
};
