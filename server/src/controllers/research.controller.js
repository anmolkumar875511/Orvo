import { researchService } from '../services/research/researchService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { graphView, researchSummaryView, researchView } from '../views/researchView.js';

export const create = asyncHandler(async (req, res) => {
  res.status(202).json(await researchService.create(req.body));
});

export const list = asyncHandler(async (req, res) => {
  const items = await researchService.list(req.validated.query);
  res.json(items.map(researchSummaryView));
});

export const get = asyncHandler(async (req, res) => {
  res.json(researchView(await researchService.get(req.validated.params.id)));
});

export const graph = asyncHandler(async (req, res) => {
  const { tasks } = await researchService.get(req.validated.params.id);
  res.json(graphView(tasks));
});

export const rerun = asyncHandler(async (req, res) => {
  res.status(202).json(await researchService.rerun(req.validated.params.id));
});

export const cancel = asyncHandler(async (req, res) => {
  res.status(202).json(await researchService.cancel(req.validated.params.id));
});
