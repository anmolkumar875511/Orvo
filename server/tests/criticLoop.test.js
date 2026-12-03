import { describe, expect, it, vi } from 'vitest';
import { RESEARCH_ID, setup, stubAgents } from './helpers/orchestratorKit.js';
import { followUp, stubCritic } from './helpers/orchestratorKit.js';

const statuses = (repo) => Object.fromEntries([...repo.state.tasks].map(([k, t]) => [k, t.status]));
const eventsOf = (bus, type) => bus.replay(RESEARCH_ID).filter((e) => e.type === type);

describe('critic loop', () => {
  it('reviews once and stops when there is nothing serious', async () => {
    const critic = stubCritic({ gaps: ['A small gap'] });
    const { run, repo, bus, types } = setup({ agents: stubAgents({ critic }) });
    await run();

    expect(critic.run).toHaveBeenCalledTimes(1);
    expect(statuses(repo)).toMatchObject({ 'critic-r1': 'done', report: 'done' });
    expect(repo.state.tasks.get('critic-r1').dependsOn).toEqual(['verify']);
    expect(repo.state.tasks.get('report').dependsOn).toEqual(['critic-r1']);

    expect(types().filter((t) => t === 'round:started')).toHaveLength(1);
    const [challenge] = eventsOf(bus, 'critic:challenge');
    expect(challenge.payload).toMatchObject({ round: 1, gaps: ['A small gap'], followUps: [] });
    expect(repo.state.research.finalReport.rounds).toHaveLength(1);
    expect(repo.state.research.status).toBe('done');
  });

  it('runs follow-up research, checks the new claims, then reviews again', async () => {
    const critic = stubCritic({
      gaps: ['Missing data'],
      followUps: [followUp('Find missing data')],
    });
    const agents = stubAgents({ critic });
    const { run, repo, bus } = setup({ agents });
    await run();

    // The follow-up is a researcher task, spawned by the critic.
    expect(repo.state.tasks.get('r1-f1')).toMatchObject({
      agent: 'researcher',
      goal: 'Find missing data',
      status: 'done',
      spawnedBy: 'critic-r1',
    });
    expect(agents.researcher.run).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1-f1', spawnedBy: 'critic-r1', round: 1 }),
      expect.anything(),
    );

    // Its new claim is fact-checked, in a task that depends on the follow-up.
    expect(repo.state.tasks.get('verify-r1')).toMatchObject({
      status: 'done',
      dependsOn: ['r1-f1'],
    });
    const checked = agents.factChecker.run.mock.calls.at(-1)[0];
    expect(checked.claimIds).toHaveLength(1);

    // The Critic then reviews again, and the report waits for the last step.
    expect(critic.run).toHaveBeenCalledTimes(2);
    expect(repo.state.tasks.get('critic-r2').dependsOn).toEqual(['verify-r1']);
    expect(repo.state.tasks.get('report').dependsOn).toEqual(['critic-r2']);

    const [first] = eventsOf(bus, 'critic:challenge');
    expect(first.payload.followUps).toEqual([
      { id: 'r1-f1', agent: 'researcher', goal: 'Find missing data', status: 'pending' },
    ]);
    const rounds = repo.state.research.finalReport.rounds;
    expect(rounds[0].followUps[0]).toMatchObject({ id: 'r1-f1', status: 'done' });
    expect(repo.state.research.rounds).toHaveLength(2);
  });

  it('stops after the maximum number of rounds, even if the Critic keeps asking', async () => {
    const critic = stubCritic(
      { followUps: [followUp('Question one')] },
      { followUps: [followUp('Question two')] },
      { followUps: [followUp('Question three')] },
    );
    const { run, repo } = setup({ agents: stubAgents({ critic }), maxCriticRounds: 2 });
    await run();

    expect(critic.run).toHaveBeenCalledTimes(2);
    expect(repo.state.tasks.has('critic-r3')).toBe(false);
    // The follow-ups of the last round still run.
    expect(repo.state.tasks.get('r2-f1').status).toBe('done');
    expect(repo.state.research.status).toBe('done');
  });

  it('does not repeat a goal that was already researched', async () => {
    const critic = stubCritic({ followUps: [followUp('find a'), followUp('Brand new question')] });
    const { run, repo } = setup({ agents: stubAgents({ critic }) });
    await run();

    // "Find A" is a goal of the plan, so only the new question becomes a task.
    expect([...repo.state.tasks.keys()].filter((k) => k.startsWith('r1-f'))).toEqual(['r1-f1']);
    expect(repo.state.tasks.get('r1-f1').goal).toBe('Brand new question');
  });

  it('can ask the Fact Checker to re-check named claims', async () => {
    const critic = stubCritic({
      followUps: [followUp('Re-check the first claim', 'factChecker', ['c1'])],
    });
    const agents = stubAgents({ critic });
    const { run, repo } = setup({ agents });
    await run();

    expect(repo.state.tasks.get('r1-f1').agent).toBe('factChecker');
    const call = agents.factChecker.run.mock.calls.find(([t]) => t.id === 'r1-f1');
    expect(call[0].claimIds).toEqual(['c1']);
  });

  it('adds the Critic’s notes to the claims it challenged', async () => {
    const critic = stubCritic({
      weakClaims: [{ claimId: 'c1', reason: 'Only one study' }],
      conflicts: [{ description: 'c2 and c3 disagree', claimIds: ['c2', 'c3'] }],
    });
    const { run, repo } = setup({ agents: stubAgents({ critic }) });
    await run();

    const claims = Object.fromEntries(repo.state.snapshot.claims.map((c) => [c.id, c.notes]));
    expect(claims.c1).toEqual(['Critic: Only one study']);
    expect(claims.c2).toEqual(['Critic: c2 and c3 disagree']);
    expect(claims.c3).toEqual(['Critic: c2 and c3 disagree']);
  });

  it('marks the run as critiquing during the loop', async () => {
    const critic = stubCritic();
    const { run, repo } = setup({ agents: stubAgents({ critic }) });
    await run();
    expect(repo.state.updates.some((u) => u.status === 'critiquing' && u.round === 1)).toBe(true);
    expect(repo.state.research.status).toBe('done');
  });

  it('skips the loop when the model budget is short, and still reports', async () => {
    const critic = stubCritic({ followUps: [followUp('More')] });
    // Enough for verify only: the stubs do not spend model calls, so give no room at all.
    const { run, repo } = setup({ agents: stubAgents({ critic }), budget: { maxLlmCalls: 0 } });
    await run();

    expect(critic.run).not.toHaveBeenCalled();
    expect(repo.state.research.status).toBe('done');
  });

  it('continues without the Critic when it fails', async () => {
    const critic = {
      run: vi.fn(async () => {
        throw new Error('model down');
      }),
    };
    const { run, repo, agents } = setup({ agents: stubAgents({ critic }) });
    await run();

    expect(repo.state.tasks.get('critic-r1').status).toBe('failed');
    expect(agents.summarizer.run).toHaveBeenCalled();
    expect(repo.state.tasks.get('report').dependsOn).toEqual(['verify']);
    expect(repo.state.research.status).toBe('done');
  });

  it('skips follow-ups that fail without stopping the run', async () => {
    const critic = stubCritic({ followUps: [followUp('Will fail')] });
    const researcher = {
      run: vi.fn(async (task, context) => {
        if (task.id === 'r1-f1') throw new Error('boom');
        return stubAgents().researcher.run(task, context);
      }),
    };
    const { run, repo } = setup({ agents: stubAgents({ critic, researcher }) });
    await run();

    expect(repo.state.tasks.get('r1-f1').status).toBe('failed');
    expect(repo.state.research.finalReport.rounds[0].followUps[0].status).toBe('failed');
    // No new claims, so no extra fact check.
    expect(repo.state.tasks.has('verify-r1')).toBe(false);
    expect(repo.state.research.status).toBe('done');
  });

  it('can be cancelled between rounds', async () => {
    let cancel;
    const critic = {
      run: vi.fn(async () => {
        cancel();
        return {
          findings: '',
          claims: [],
          sources: [],
          notes: [],
          critique: {
            gaps: [],
            conflicts: [],
            weakClaims: [],
            followUps: [{ agent: 'researcher', goal: 'More', claimIds: [] }],
          },
        };
      }),
    };
    const { run, orchestrator, repo } = setup({ agents: stubAgents({ critic }) });
    cancel = () => orchestrator.cancel(RESEARCH_ID);
    await run();

    expect(repo.state.research.status).toBe('cancelled');
    expect(repo.state.tasks.get('r1-f1')?.status).not.toBe('done');
  });

  it('does nothing when there is no Critic or the limit is zero', async () => {
    const withLimit = setup({ agents: stubAgents({ critic: stubCritic() }), maxCriticRounds: 0 });
    await withLimit.run();
    expect(withLimit.agents.critic.run).not.toHaveBeenCalled();
    expect(withLimit.repo.state.tasks.has('critic-r1')).toBe(false);
  });
});
