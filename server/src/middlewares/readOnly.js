import { AppError } from '../utils/AppError.js';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// For a public demo: visitors can browse saved runs, but nothing can start work or change data,
// so nobody can spend the model quota.
export const createReadOnlyGuard = (enabled) => (req, _res, next) => {
  if (!enabled || READ_METHODS.has(req.method)) return next();
  return next(
    new AppError('This demo is read-only. Open a saved run from History.', 403, {
      code: 'READ_ONLY',
    }),
  );
};
