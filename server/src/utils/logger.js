import { env } from '../config/env.js';

const write = (level, args) => {
  if (env.isTest) return;
  const method = level === 'debug' ? 'log' : level;
  console[method](`[${new Date().toISOString()}] ${level.toUpperCase()}`, ...args);
};

export const logger = {
  debug: (...args) => !env.isProd && write('debug', args),
  info: (...args) => write('info', args),
  warn: (...args) => write('warn', args),
  error: (...args) => write('error', args),
};
