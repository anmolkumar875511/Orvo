import { describe, expect, it, vi } from 'vitest';
import { RESEARCH_ID, setup, stubAgents } from './helpers/orchestratorKit.js';

const earlier = {
  id: 'm1',
  researchId: 'old1',
  query: 'Earlier question',
  summary: 'Earlier finding.',
  topics: ['sleep'],
  score: 0.82,
};

describe('memory in a run', () => {
  it('recalls related research for the question and gives it to the agents', async () => {
    const memory = { recall: vi.fn(async () => [earlier]), remember: vi.fn() };
    const agents = stubAgents();
    const { run, repo, bus } = setup({ agents, memory });
    await run();

    expect(memory.recall).toHaveBeenCalledWith({ query: 'Does sleep affect memory?' });
    expect(agents.planner.run.mock.calls[0][1].memories).toEqual([earlier]);
    expect(agents.analyst.run.mock.calls[0][1].memories).toEqual([earlier]);

    const planEvent = bus.replay(RESEARCH_ID).find((e) => e.type === 'plan:created');
    // The plan event and the saved run carry a short preview (no topics).
    const { topics: _topics, ...preview } = earlier;
    expect(planEvent.payload.memories).toEqual([preview]);
    expect(repo.state.research.memoriesUsed).toEqual([preview]);
  });

  it('saves a memory after the report is announced', async () => {
    let eventsWhenSaved = null;
    const memory = { recall: vi.fn(async () => []), remember: vi.fn() };
    const { run, bus } = setup({ memory });
    memory.remember.mockImplementation(async () => {
      eventsWhenSaved = bus.replay(RESEARCH_ID).map((e) => e.type);
    });
    await run();

    expect(memory.remember).toHaveBeenCalledTimes(1);
    expect(memory.remember).toHaveBeenCalledWith({
      researchId: RESEARCH_ID,
      query: 'Does sleep affect memory?',
      report: expect.objectContaining({ title: 'Title' }),
    });
    expect(eventsWhenSaved.at(-1)).toBe('report:ready');
  });

  it('does not save a memory for a failed or cancelled run', async () => {
    const memory = { recall: vi.fn(async () => []), remember: vi.fn() };
    const failing = {
      run: vi.fn(async () => {
        throw new Error('x');
      }),
    };
    const { run } = setup({
      memory,
      agents: stubAgents({ researcher: failing, analyst: failing }),
    });
    await run();
    expect(memory.remember).not.toHaveBeenCalled();
  });

  it('carries on when recall fails', async () => {
    const memory = {
      recall: vi.fn().mockRejectedValue(new Error('no embeddings')),
      remember: vi.fn(),
    };
    const { run, repo } = setup({ memory });
    await run();
    expect(repo.state.research.status).toBe('done');
    expect(repo.state.research.memoriesUsed).toEqual([]);
  });

  it('carries on when saving the memory fails', async () => {
    const memory = {
      recall: vi.fn(async () => []),
      remember: vi.fn().mockRejectedValue(new Error('db down')),
    };
    const { run, repo, types } = setup({ memory });
    await run();
    expect(repo.state.research.status).toBe('done');
    expect(types().at(-1)).toBe('report:ready');
  });

  it('works without any memory service', async () => {
    const { run, repo } = setup();
    await run();
    expect(repo.state.research.memoriesUsed).toEqual([]);
  });
});
