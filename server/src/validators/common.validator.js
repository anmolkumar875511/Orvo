import { z } from 'zod';

export const runIdParamSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/, 'Invalid run id'),
});

export const objectIdParamSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id'),
});
