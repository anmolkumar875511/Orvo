import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { API_PREFIX } from './config/constants.js';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middlewares/errorHandler.js';
import { apiLimiter } from './middlewares/rateLimit.js';
import routes from './routes/index.js';

export const createApp = () => {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_URL }));
  app.use(express.json({ limit: '1mb' }));
  app.use(API_PREFIX, apiLimiter, routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
};

export default createApp();
