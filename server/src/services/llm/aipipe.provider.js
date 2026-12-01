import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';

const authHeaders = () => {
  if (!env.AIPIPE_TOKEN)
    throw new AppError('AIPIPE_TOKEN is not set', 500, { code: 'CONFIG_ERROR' });
  return { Authorization: `Bearer ${env.AIPIPE_TOKEN}`, 'Content-Type': 'application/json' };
};

const post = async (url, body, label) => {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.LLM_TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(`${label} request failed: ${err.message}`, 502, { code: 'LLM_UNREACHABLE' });
  }
  if (!res.ok) {
    throw new AppError(`${label} error ${res.status}`, 502, { code: 'LLM_ERROR' });
  }
  return res.json();
};

export const chat = async ({ model, messages, json = false, maxTokens, temperature = 0.2 }) => {
  const data = await post(
    `${env.AIPIPE_BASE_URL}/chat/completions`,
    {
      model,
      messages,
      temperature,
      ...(maxTokens && { max_tokens: maxTokens }),
      ...(json && { response_format: { type: 'json_object' } }),
    },
    'LLM',
  );
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    throw new AppError('LLM returned an empty response', 502, { code: 'LLM_EMPTY' });
  }
  return { content, usage: { totalTokens: data.usage?.total_tokens ?? 0 } };
};

export const embed = async (inputs, model = env.EMBEDDING_MODEL) => {
  const data = await post(
    `${env.AIPIPE_EMBED_URL}/embeddings`,
    { model, input: inputs },
    'Embedding',
  );
  if (!Array.isArray(data.data)) {
    throw new AppError('Embedding response is invalid', 502, { code: 'LLM_EMPTY' });
  }
  return data.data.map((d) => d.embedding);
};
