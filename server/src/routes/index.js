import { Router } from 'express';
import { env } from '../config/env.js';
import * as healthController from '../controllers/health.controller.js';
import devRoutes from './dev.routes.js';
import documentRoutes from './document.routes.js';
import researchRoutes from './research.routes.js';

const router = Router();

router.get('/health', healthController.check);
router.use('/research', researchRoutes);
router.use('/documents', documentRoutes);
if (!env.isProd) router.use('/dev', devRoutes);

export default router;
