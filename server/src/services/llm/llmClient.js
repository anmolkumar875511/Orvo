import { AGENT_MAX_TOKENS, AGENT_TIER } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { createCache, hashKey } from '../../utils/cache.js';
import * as aipipe from './aipipe.provider.js';
import { guardJson } from './jsonGuard.js';

const JSON_RULE = {
  role: 'system',
  content: 'Reply with one valid JSON value only. No markdown, no code fences, no extra text.',
};

export const createLlmClient = ({
  provider = aipipe,
  cache = createCache(),
  embedCache = createCache({ maxSize: 5000 }),
  models = { fast: env.LLM_MODEL_FAST, smart: env.LLM_MODEL_SMART },
  embeddingModel = env.EMBEDDING_MODEL,
} = {}) => {
  const resolve = (role) => {
    const tier = AGENT_TIER[role];
    if (!tier) throw new AppError(`Unknown agent role: ${role}`, 500, { code: 'CONFIG_ERROR' });
    const model = models[tier];
    if (!model) {
      throw new AppError(`No model set for tier "${tier}"`, 500, { code: 'CONFIG_ERROR' });
    }
    return { model, maxTokens: AGENT_MAX_TOKENS[role] };
  };

  const callProvider = async ({ model, messages, json, maxTokens, temperature, budget }) => {
    budget?.chargeLlmCall();
    const { content, usage } = await provider.chat({
      model,
      messages,
      json,
      maxTokens,
      temperature,
    });
    budget?.addTokens(usage?.totalTokens);
    return content;
  };

  const chat = async ({ role, messages, maxTokens, temperature, budget, useCache = true }) => {
    const resolved = resolve(role);
    const limit = maxTokens ?? resolved.maxTokens;
    const key = hashKey(resolved.model, messages, limit, temperature, 'text');

    if (useCache && cache.has(key)) return cache.get(key);

    const content = await callProvider({
      model: resolved.model,
      messages,
      maxTokens: limit,
      temperature,
      budget,
    });
    if (useCache) cache.set(key, content);
    return content;
  };

  const chatJson = async ({ role, messages, schema, maxTokens, budget, useCache = true }) => {
    const resolved = resolve(role);
    const limit = maxTokens ?? resolved.maxTokens;
    const base = [JSON_RULE, ...messages];
    const key = hashKey(resolved.model, base, limit, 'json');

    if (useCache && cache.has(key)) return cache.get(key);

    const data = await guardJson({
      schema,
      call: (feedback) =>
        callProvider({
          model: resolved.model,
          messages: feedback
            ? [
                ...base,
                { role: 'assistant', content: feedback.raw },
                {
                  role: 'user',
                  content: `That reply was invalid (${feedback.error}). Reply again with valid JSON only.`,
                },
              ]
            : base,
          json: true,
          maxTokens: limit,
          budget,
        }),
    });

    if (useCache) cache.set(key, data);
    return data;
  };

  // Each text is embedded once. Cached vectors are reused and only new texts hit the API.
  const embed = async (texts) => {
    if (!embeddingModel) {
      throw new AppError('EMBEDDING_MODEL is not set', 500, { code: 'CONFIG_ERROR' });
    }
    const keys = texts.map((text) => hashKey(embeddingModel, text));
    const pending = new Map();
    keys.forEach((key, i) => {
      if (!embedCache.has(key) && !pending.has(key)) pending.set(key, texts[i]);
    });

    if (pending.size) {
      const vectors = await provider.embed([...pending.values()], embeddingModel);
      [...pending.keys()].forEach((key, n) => embedCache.set(key, vectors[n]));
    }
    return keys.map((key) => embedCache.get(key));
  };

  return { chat, chatJson, embed };
};

export const llmClient = createLlmClient();
