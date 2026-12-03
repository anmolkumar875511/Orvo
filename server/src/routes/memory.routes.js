import { Router } from 'express';
import * as memoryController from '../controllers/memory.controller.js';
import { validate } from '../middlewares/validate.js';
import { objectIdParamSchema } from '../validators/common.validator.js';

const router = Router();

router.get('/', memoryController.list);
router.delete('/:id', validate(objectIdParamSchema, 'params'), memoryController.remove);

export default router;
