import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z.string().default(''),
  CLIENT_URL: z.url().default('http://localhost:5173'),

  AIPIPE_TOKEN: z.string().default(''),
  AIPIPE_BASE_URL: z.url().default('https://aipipe.org/openrouter/v1'),
  AIPIPE_EMBED_URL: z.url().default('https://aipipe.org/openai/v1'),
  LLM_MODEL_FAST: z.string().default(''),
  LLM_MODEL_SMART: z.string().default(''),
  EMBEDDING_MODEL: z.string().default(''),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),

  MAX_LLM_CALLS_PER_RUN: z.coerce.number().int().positive().default(20),
  MAX_TOOL_CALLS_PER_RUN: z.coerce.number().int().positive().default(25),
  MAX_TOKENS_PER_RUN: z.coerce.number().int().positive().default(60_000),
  AGENT_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),
  MAX_CRITIC_ROUNDS: z.coerce.number().int().min(0).default(2),

  TAVILY_API_KEY: z.string().default(''),
  TOOL_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  console.error(`Invalid environment:\n${lines.join('\n')}`);
  process.exit(1);
}

export const env = Object.freeze({
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
});
