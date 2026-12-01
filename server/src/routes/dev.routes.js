import { Router } from 'express';
import * as devController from '../controllers/dev.controller.js';
import { validate } from '../middlewares/validate.js';
import { runIdParamSchema } from '../validators/common.validator.js';

const router = Router();

router.post('/fake-run/:id', validate(runIdParamSchema, 'params'), devController.startFakeRun);

export default router;
