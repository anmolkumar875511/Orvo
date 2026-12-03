import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { extractJson, guardJson } from '../src/services/llm/jsonGuard.js';

const schema = z.object({ tasks: z.array(z.string()) });

describe('extractJson', () => {
  it('parses plain JSON', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it('strips code fences', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('finds JSON inside extra text', () => {
    expect(extractJson('Sure! Here it is: {"a":1} Hope it helps.')).toEqual({ a: 1 });
  });

  it('throws when there is no JSON', () => {
    expect(() => extractJson('no json here')).toThrow();
  });
});

describe('guardJson', () => {
  it('returns data when the first reply is valid', async () => {
    const call = vi.fn().mockResolvedValue('{"tasks":["a"]}');
    await expect(guardJson({ call, schema })).resolves.toEqual({ tasks: ['a'] });
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith(null);
  });

  it('retries once with feedback, then succeeds', async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce('{"tasks":"oops"}')
      .mockResolvedValueOnce('{"tasks":[]}');
    await expect(guardJson({ call, schema })).resolves.toEqual({ tasks: [] });
    expect(call).toHaveBeenCalledTimes(2);
    expect(call.mock.calls[1][0]).toMatchObject({ raw: '{"tasks":"oops"}' });
  });

  it('fails after the retry is used', async () => {
    const call = vi.fn().mockResolvedValue('not json');
    await expect(guardJson({ call, schema })).rejects.toMatchObject({
      statusCode: 502,
      code: 'INVALID_MODEL_OUTPUT',
    });
    expect(call).toHaveBeenCalledTimes(2);
  });
});
