import path from 'node:path';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { DOCUMENTS } from '../config/constants.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: DOCUMENTS.MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (DOCUMENTS.ALLOWED_EXTENSIONS.includes(ext)) return cb(null, true);
    return cb(
      new AppError(`Only ${DOCUMENTS.ALLOWED_EXTENSIONS.join(', ')} files are supported`, 415, {
        code: 'UNSUPPORTED_FILE',
      }),
    );
  },
});

export const uploadSingle = multerUpload.single('file');

export const uploadLimiter = env.isTest
  ? (_req, _res, next) => next()
  : rateLimit({
      windowMs: 60_000,
      limit: 20,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: { code: 'RATE_LIMITED', message: 'Too many uploads, try again soon' } },
    });
