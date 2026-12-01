import { z } from 'zod';

export const runIdParamSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/, 'Invalid run id'),
});
