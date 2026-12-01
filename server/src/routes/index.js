import { Router } from 'express';
import { env } from '../config/env.js';
import * as healthController from '../controllers/health.controller.js';
import devRoutes from './dev.routes.js';
import researchRoutes from './research.routes.js';

const router = Router();

router.get('/health', healthController.check);
router.use('/research', researchRoutes);
if (!env.isProd) router.use('/dev', devRoutes);

export default router;
