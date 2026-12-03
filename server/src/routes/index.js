import { Router } from 'express';
import { env } from '../config/env.js';
import * as healthController from '../controllers/health.controller.js';
import { createReadOnlyGuard } from '../middlewares/readOnly.js';
import devRoutes from './dev.routes.js';
import documentRoutes from './document.routes.js';
import memoryRoutes from './memory.routes.js';
import researchRoutes from './research.routes.js';

const router = Router();

router.get('/health', healthController.check);
const readOnly = createReadOnlyGuard(env.READ_ONLY);

router.use('/research', readOnly, researchRoutes);
router.use('/documents', readOnly, documentRoutes);
router.use('/memory', readOnly, memoryRoutes);
if (!env.isProd) router.use('/dev', devRoutes);

export default router;
