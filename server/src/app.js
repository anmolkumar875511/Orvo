import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { API_PREFIX } from './config/constants.js';
import { env } from './config/env.js';
import { isAllowedOrigin } from './utils/origin.js';
import { errorHandler, notFound } from './middlewares/errorHandler.js';
import { apiLimiter } from './middlewares/rateLimit.js';
import routes from './routes/index.js';

export const createApp = () => {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.use(
    cors({
      // No Origin header means curl, a health check or the same site: allowed.
      origin: (origin, done) => done(null, !origin || isAllowedOrigin(origin, env.CLIENT_ORIGINS)),
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.get('/', (_req, res) => res.json({ name: 'orvo-api', health: `${API_PREFIX}/health` }));
  app.use(API_PREFIX, apiLimiter, routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
};

export default createApp();
