import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const passThrough = (_req, _res, next) => next();

const make = (options) =>
  env.isTest
    ? passThrough
    : rateLimit({
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, try again soon' } },
        ...options,
      });

export const apiLimiter = make({ windowMs: 60_000, limit: 120 });
export const runLimiter = make({ windowMs: 60_000, limit: 10 });
