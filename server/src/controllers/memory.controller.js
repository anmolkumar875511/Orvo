import { memoryService } from '../services/memory/memoryService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { memoryView } from '../views/memoryView.js';

export const list = asyncHandler(async (_req, res) => {
  res.json((await memoryService.list()).map(memoryView));
});

export const remove = asyncHandler(async (req, res) => {
  await memoryService.remove(req.validated.params.id);
  res.status(204).end();
});
