import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

export const notFound = (req, _res, next) =>
  next(
    new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, { code: 'NOT_FOUND' }),
  );

const normalize = (err) => {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return new AppError('Invalid request', 400, { code: 'VALIDATION_ERROR', details });
  }
  if (err.name === 'MulterError') {
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    return new AppError(
      tooBig ? 'File is too large (10 MB max)' : err.message,
      tooBig ? 413 : 400,
      { code: tooBig ? 'FILE_TOO_LARGE' : 'UPLOAD_ERROR' },
    );
  }
  if (err.type === 'entity.parse.failed') {
    return new AppError('Request body is not valid JSON', 400, { code: 'BAD_JSON' });
  }
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return new AppError(err.message, 400, { code: 'VALIDATION_ERROR' });
  }
  return null;
};

export const errorHandler = (err, _req, res, _next) => {
  const known = normalize(err);
  if (!known) logger.error(err);

  if (res.headersSent) return res.end();

  const status = known?.statusCode ?? 500;
  const message = known ? known.message : env.isProd ? 'Something went wrong' : err.message;

  res.status(status).json({
    error: { code: known?.code ?? 'INTERNAL_ERROR', message, details: known?.details },
  });
};
