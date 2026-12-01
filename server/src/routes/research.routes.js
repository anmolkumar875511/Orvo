import { Router } from 'express';
import * as streamController from '../controllers/stream.controller.js';
import { validate } from '../middlewares/validate.js';
import { runIdParamSchema } from '../validators/common.validator.js';

const router = Router();

router.get('/:id/stream', validate(runIdParamSchema, 'params'), streamController.stream);

export default router;
