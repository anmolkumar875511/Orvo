import app from './app.js';
import { connectDb, disconnectDb } from './config/db.js';
import { env } from './config/env.js';
import { researchRepo } from './services/orchestrator/researchRepo.js';
import { logger } from './utils/logger.js';

const start = async () => {
  if (env.MONGO_URI) {
    await connectDb();
    await researchRepo.failStaleRuns('The server restarted while this run was in progress');
  } else if (env.isProd) throw new Error('MONGO_URI is required in production');
  else logger.warn('MONGO_URI not set, running without a database');

  const server = app.listen(env.PORT, () => logger.info(`Orvo server on :${env.PORT}`));

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down`);
    server.close();
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

process.on('unhandledRejection', (reason) => logger.error('Unhandled rejection', reason));

start().catch((err) => {
  logger.error(err);
  process.exit(1);
});
