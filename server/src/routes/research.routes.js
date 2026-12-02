import { Router } from 'express';
import * as researchController from '../controllers/research.controller.js';
import * as streamController from '../controllers/stream.controller.js';
import { runLimiter } from '../middlewares/rateLimit.js';
import { validate } from '../middlewares/validate.js';
import { objectIdParamSchema, runIdParamSchema } from '../validators/common.validator.js';
import { createResearchSchema, listResearchQuerySchema } from '../validators/research.validator.js';

const router = Router();
const byId = validate(objectIdParamSchema, 'params');

router.post('/', runLimiter, validate(createResearchSchema), researchController.create);
router.get('/', validate(listResearchQuerySchema, 'query'), researchController.list);
router.get('/:id', byId, researchController.get);
router.get('/:id/stream', validate(runIdParamSchema, 'params'), streamController.stream);
router.get('/:id/graph', byId, researchController.graph);
router.post('/:id/rerun', runLimiter, byId, researchController.rerun);
router.post('/:id/cancel', byId, researchController.cancel);

export default router;
