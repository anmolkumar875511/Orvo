import mongoose from 'mongoose';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

export const connectDb = async () => {
  if (!env.MONGO_URI) throw new AppError('MONGO_URI is not set', 500, { code: 'CONFIG_ERROR' });
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGO_URI);
  logger.info('MongoDB connected');
};

export const disconnectDb = () => mongoose.disconnect();

export const isDbReady = () => mongoose.connection.readyState === 1;

export const assertDbReady = () => {
  if (!isDbReady()) {
    throw new AppError('Database is not connected. Set MONGO_URI and restart the server.', 503, {
      code: 'DB_UNAVAILABLE',
    });
  }
};
