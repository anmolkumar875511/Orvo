import { Router } from 'express';
import * as documentController from '../controllers/document.controller.js';
import { validate } from '../middlewares/validate.js';
import { uploadLimiter, uploadSingle } from '../middlewares/upload.js';
import { objectIdParamSchema } from '../validators/common.validator.js';

const router = Router();

router.post('/', uploadLimiter, uploadSingle, documentController.upload);
router.get('/', documentController.list);
router.delete('/:id', validate(objectIdParamSchema, 'params'), documentController.remove);

export default router;
