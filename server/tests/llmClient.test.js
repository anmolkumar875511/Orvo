import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AGENTS } from '../src/config/constants.js';
import { createBudget } from '../src/services/llm/budgetGuard.js';
import { createLlmClient } from '../src/services/llm/llmClient.js';

const models = { fast: 'fast-model', smart: 'smart-model' };
const messages = [{ role: 'user', content: 'hello' }];

let provider;
let client;

beforeEach(() => {
  provider = {
    chat: vi.fn().mockResolvedValue({ content: 'hi', usage: { totalTokens: 10 } }),
    embed: vi.fn(async (texts) => texts.map((t) => [t.length])),
  };
  client = createLlmClient({ provider, models, embeddingModel: 'embed-model' });
});

describe('chat', () => {
  it('uses the fast model for researcher and smart model for critic', async () => {
    await client.chat({ role: AGENTS.RESEARCHER, messages });
    await client.chat({ role: AGENTS.CRITIC, messages });
    expect(provider.chat.mock.calls[0][0].model).toBe('fast-model');
    expect(provider.chat.mock.calls[1][0].model).toBe('smart-model');
  });

  it('caches the same request', async () => {
    const budget = createBudget({ maxLlmCalls: 5 });
    await client.chat({ role: AGENTS.RESEARCHER, messages, budget });
    await client.chat({ role: AGENTS.RESEARCHER, messages, budget });
    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(budget.snapshot().used.llmCalls).toBe(1);
  });

  it('charges the budget and tracks tokens', async () => {
    const budget = createBudget();
    await client.chat({ role: AGENTS.PLANNER, messages, budget });
    expect(budget.snapshot().used).toMatchObject({ llmCalls: 1, tokens: 10 });
  });

  it('refuses to call the provider when the budget is spent', async () => {
    const budget = createBudget({ maxLlmCalls: 0 });
    await expect(client.chat({ role: AGENTS.PLANNER, messages, budget })).rejects.toMatchObject({
      code: 'BUDGET_EXCEEDED',
    });
    expect(provider.chat).not.toHaveBeenCalled();
  });

  it('fails clearly when the model is not configured', async () => {
    const empty = createLlmClient({ provider, models: { fast: '', smart: '' } });
    await expect(empty.chat({ role: AGENTS.PLANNER, messages })).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
    });
  });

  it('rejects unknown roles', async () => {
    await expect(client.chat({ role: 'ghost', messages })).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
    });
  });
});

describe('chatJson', () => {
  const schema = z.object({ ok: z.boolean() });

  it('returns validated data', async () => {
    provider.chat.mockResolvedValue({ content: '{"ok":true}', usage: { totalTokens: 5 } });
    await expect(client.chatJson({ role: AGENTS.PLANNER, messages, schema })).resolves.toEqual({
      ok: true,
    });
    expect(provider.chat.mock.calls[0][0].json).toBe(true);
  });

  it('retries once on bad JSON and counts both calls', async () => {
    provider.chat
      .mockResolvedValueOnce({ content: 'nope', usage: { totalTokens: 5 } })
      .mockResolvedValueOnce({ content: '{"ok":false}', usage: { totalTokens: 5 } });
    const budget = createBudget();
    await expect(
      client.chatJson({ role: AGENTS.PLANNER, messages, schema, budget }),
    ).resolves.toEqual({ ok: false });
    expect(budget.snapshot().used.llmCalls).toBe(2);
    const retryMessages = provider.chat.mock.calls[1][0].messages;
    expect(retryMessages.at(-2)).toEqual({ role: 'assistant', content: 'nope' });
  });

  it('caches only valid results', async () => {
    provider.chat.mockResolvedValue({ content: '{"ok":true}', usage: {} });
    await client.chatJson({ role: AGENTS.PLANNER, messages, schema });
    await client.chatJson({ role: AGENTS.PLANNER, messages, schema });
    expect(provider.chat).toHaveBeenCalledTimes(1);
  });
});

describe('embed', () => {
  it('fails clearly when the embedding model is not set', async () => {
    const noModel = createLlmClient({ provider, models, embeddingModel: '' });
    await expect(noModel.embed(['x'])).rejects.toMatchObject({ code: 'CONFIG_ERROR' });
    expect(provider.embed).not.toHaveBeenCalled();
  });

  it('keeps order and embeds each text once', async () => {
    const first = await client.embed(['aa', 'b', 'aa']);
    expect(first).toEqual([[2], [1], [2]]);
    expect(provider.embed).toHaveBeenCalledWith(['aa', 'b'], 'embed-model');

    await client.embed(['b', 'cccc']);
    expect(provider.embed).toHaveBeenLastCalledWith(['cccc'], 'embed-model');
  });

  it('skips the API when everything is cached', async () => {
    await client.embed(['x']);
    await client.embed(['x']);
    expect(provider.embed).toHaveBeenCalledTimes(1);
  });
});
