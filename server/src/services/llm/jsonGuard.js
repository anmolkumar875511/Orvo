import { AppError } from '../../utils/AppError.js';

const FENCE = /^```(?:json)?\s*([\s\S]*?)\s*```$/i;

export const extractJson = (text) => {
  const trimmed = String(text).trim();
  const unfenced = FENCE.exec(trimmed)?.[1] ?? trimmed;

  try {
    return JSON.parse(unfenced);
  } catch {
    const start = unfenced.search(/[{[]/);
    const end = Math.max(unfenced.lastIndexOf('}'), unfenced.lastIndexOf(']'));
    if (start === -1 || end <= start) throw new Error('No JSON found in reply');
    return JSON.parse(unfenced.slice(start, end + 1));
  }
};

const describeIssues = (error) =>
  error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');

// call(feedback) -> raw text. feedback is null on the first try, then { raw, error }.
export const guardJson = async ({ call, schema, retries = 1 }) => {
  let feedback = null;
  let lastError = 'unknown error';

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const raw = await call(feedback);
    try {
      const result = schema.safeParse(extractJson(raw));
      if (result.success) return result.data;
      lastError = describeIssues(result.error);
    } catch (err) {
      lastError = err.message;
    }
    feedback = { raw, error: lastError };
  }

  throw new AppError(`Model returned invalid JSON: ${lastError}`, 502, {
    code: 'INVALID_MODEL_OUTPUT',
  });
};
