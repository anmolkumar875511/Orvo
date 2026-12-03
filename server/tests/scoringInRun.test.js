import { describe, expect, it, vi } from 'vitest';
import { followUp, setup, stubAgents, stubCritic } from './helpers/orchestratorKit.js';

const scorerWith = (score) => ({
  score: vi.fn(
    async ({ sources }) =>
      new Map(
        sources.map((s) => [
          s.id,
          { credibility: score, relevance: score, freshness: score, score },
        ]),
      ),
  ),
});

const snapshotSources = (repo) =>
  Object.fromEntries(repo.state.snapshot.sources.map((s) => [s.id, s]));

describe('source scoring in a run', () => {
  it('scores sources before the fact check, using the goal of the task that found each one', async () => {
    const scorer = scorerWith(0.9);
    let unscoredAtVerify = null;
    const agents = stubAgents();
    const original = agents.factChecker.run.getMockImplementation();
    agents.factChecker.run.mockImplementation(async (task, context) => {
      unscoredAtVerify ??= context.allSources().filter((s) => s.score == null).length;
      return original(task, context);
    });
    const { run } = setup({ agents, scorer });
    await run();

    expect(unscoredAtVerify).toBe(0);
    const firstCall = scorer.score.mock.calls[0][0];
    const goalOf = firstCall.goalOf;
    expect(goalOf('s1')).toBe('Find A');
    expect(goalOf('s2')).toBe('Find B');
    expect(firstCall.query).toBe('Does sleep affect memory?');
  });

  it('only scores sources that are new', async () => {
    const scorer = scorerWith(0.9);
    const { run } = setup({ scorer });
    await run();

    const seen = scorer.score.mock.calls.flatMap(([{ sources }]) => sources.map((s) => s.id));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('uses the verify task query for sources the fact check found', async () => {
    const scorer = scorerWith(0.9);
    const { run } = setup({ scorer });
    await run();

    const lastCall = scorer.score.mock.calls.at(-1)[0];
    expect(lastCall.goalOf(lastCall.sources[0].id)).toBe('Does sleep affect memory?');
  });

  it('saves the scores with the sources', async () => {
    const { run, repo } = setup({ scorer: scorerWith(0.8) });
    await run();

    const sources = Object.values(snapshotSources(repo));
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.every((s) => s.score === 0.8 && s.credibility === 0.8)).toBe(true);
    expect(repo.state.research.finalReport.sources.every((s) => s.score === 0.8)).toBe(true);
  });

  it('labels claims from the scores: weak sources cannot verify a claim', async () => {
    const weak = setup({ scorer: scorerWith(0.2) });
    await weak.run();
    expect(weak.repo.state.snapshot.claims.every((c) => c.status === 'uncertain')).toBe(true);

    const strong = setup({ scorer: scorerWith(0.9) });
    await strong.run();
    expect(strong.repo.state.snapshot.claims.every((c) => c.status === 'verified')).toBe(true);
  });

  it('keeps going with default scores when scoring fails', async () => {
    const scorer = { score: vi.fn().mockRejectedValue(new Error('embeddings down')) };
    const { run, repo } = setup({ scorer });
    await run();

    expect(repo.state.research.status).toBe('done');
    expect(repo.state.snapshot.claims.every((c) => c.status === 'verified')).toBe(true);
  });

  it('scores the sources that follow-up research found, then relabels', async () => {
    const scorer = scorerWith(0.9);
    const critic = stubCritic({ followUps: [followUp('Look elsewhere')] });
    const { run, repo } = setup({ agents: stubAgents({ critic }), scorer });
    await run();

    const all = Object.values(snapshotSources(repo));
    expect(all.every((s) => s.score != null)).toBe(true);
    expect(scorer.score.mock.calls.length).toBeGreaterThanOrEqual(3);
  });
});
