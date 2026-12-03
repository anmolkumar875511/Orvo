import { describe, expect, it, vi } from 'vitest';
import { createAgents } from '../src/services/agents/index.js';
import { createMemoryService } from '../src/services/memory/memoryService.js';
import { createSourceScorer } from '../src/services/scoring/sourceScorer.js';
import { fakeTools, final, useTools } from './helpers/agentKit.js';
import { setup } from './helpers/orchestratorKit.js';

const WORDS = ['sleep', 'memory', 'nap', 'coffee'];
const vectorOf = (text) => WORDS.map((w) => (text.toLowerCase().includes(w) ? 1 : 0));

const results = [
  {
    url: 'https://www.cdc.gov/sleep',
    title: 'Sleep and memory',
    domain: 'cdc.gov',
    publishedAt: '2026-10-01',
    snippet: 'Sleep memory study',
  },
  {
    url: 'https://someone.medium.com/naps',
    title: 'Why I nap',
    domain: 'someone.medium.com',
    publishedAt: '2019-03-01',
    snippet: 'My nap routine',
  },
  {
    url: 'https://www.nature.com/articles/sleep',
    title: 'Sleep consolidates memory',
    domain: 'nature.com',
    publishedAt: '2025-06-01',
    snippet: 'Sleep memory research',
  },
];

// One model behind every role, answering from what the prompt says.
const makeLlm = () => ({
  embed: vi.fn(async (texts) => texts.map(vectorOf)),
  chatJson: vi.fn(async ({ messages, schema }) => {
    const system = messages[0].content;
    const user = messages[1].content;
    const observed = messages.some((m) => m.role === 'user' && m.content.startsWith('###'));
    let reply;

    if (system.includes('You are the Planner')) {
      reply = {
        tasks: [
          {
            id: 't1',
            agent: 'researcher',
            goal: 'Find evidence on sleep and memory',
            dependsOn: [],
          },
          { id: 't2', agent: 'researcher', goal: 'Find evidence on naps', dependsOn: [] },
        ],
      };
    } else if (system.includes('You are a Researcher')) {
      const goal = user.match(/Your task \(([^)]+)\): (.*)/);
      const claims = goal[2].includes('peer-reviewed')
        ? [{ text: 'Naps improve memory in adults.', sourceIds: ['s3'] }]
        : goal[2].includes('naps')
          ? [{ text: 'Naps help memory.', sourceIds: ['s2'] }]
          : [{ text: 'Sleep consolidates memory.', sourceIds: ['s1', 's3'] }];
      reply = observed
        ? final({ findings: `Found: ${goal[2]}`, claims })
        : useTools({ tool: 'webSearch', input: { query: goal[2] } });
    } else if (system.includes('You are a Fact Checker')) {
      const checks = [];
      if (user.includes('Sleep consolidates'))
        checks.push({
          claimId: user.match(/\[(c\d+)\] Sleep consolidates/)[1],
          verdict: 'supported',
          supportIds: ['s1'],
        });
      if (user.includes('Naps improve'))
        checks.push({
          claimId: user.match(/\[(c\d+)\] Naps improve/)[1],
          verdict: 'supported',
          supportIds: ['s1'],
        });
      if (user.includes('Naps help'))
        checks.push({ claimId: user.match(/\[(c\d+)\] Naps help/)[1], verdict: 'unverified' });
      reply = observed
        ? final({ checks })
        : useTools({ tool: 'webSearch', input: { query: 'verify' } });
    } else if (system.includes('You are the Critic')) {
      reply = user.includes('review round 1')
        ? final({
            gaps: ['Naps rest on a blog post'],
            weakClaims: [
              { claimId: user.match(/\[(c\d+)\] Naps help/)[1], reason: 'Blog source only' },
            ],
            followUpTasks: [{ agent: 'researcher', goal: 'Find peer-reviewed evidence on naps' }],
          })
        : final({});
    } else {
      reply = {
        title: 'Sleep and memory',
        answer: 'Sleep helps memory [s1][s3]. Naps may help too [s2].',
        keyTakeaways: ['Sleep matters.'],
        limitations: ['Nap evidence is thin.'],
        summary: 'Sleep consolidates memory; nap evidence is thinner.',
        topics: ['sleep', 'memory'],
      };
    }
    return schema.parse(reply);
  }),
});

const buildRun = ({ memory, llm = makeLlm() }) => {
  const tools = fakeTools({ search: results });
  return setup({
    agents: createAgents({ llm, tools }),
    scorer: createSourceScorer({ llm, now: () => Date.parse('2026-11-25T00:00:00Z') }),
    memory,
    budget: { maxLlmCalls: 60, maxToolCalls: 60 },
  });
};

const memoryStore = (llm) => {
  const store = [];
  const repo = {
    create: vi.fn(async (data) => store.push({ _id: `m${store.length + 1}`, ...data })),
    candidates: vi.fn(async () => store),
    list: vi.fn(async () => store),
    remove: vi.fn(),
  };
  return { store, service: createMemoryService({ repo, llm, assertDb: () => {} }) };
};

describe('the Victory features working together', () => {
  it('scores sources, labels claims from the scores, researches the Critic’s gaps, and remembers', async () => {
    const llm = makeLlm();
    const { store, service } = memoryStore(llm);
    const { run, repo } = buildRun({ memory: service, llm });
    await run();

    expect(repo.state.research.status).toBe('done');

    // Scores: a government site beats an old blog.
    const sources = Object.fromEntries(repo.state.snapshot.sources.map((s) => [s.domain, s]));
    expect(sources['cdc.gov'].credibility).toBe(0.95);
    expect(sources['someone.medium.com'].credibility).toBe(0.25);
    expect(sources['cdc.gov'].score).toBeGreaterThan(sources['someone.medium.com'].score);
    expect(Object.values(sources).every((s) => s.score != null && s.relevance != null)).toBe(true);

    // The Critic asked for more, so there are two rounds and a re-check.
    const tasks = [...repo.state.tasks.keys()];
    expect(tasks).toEqual([
      't1',
      't2',
      'verify',
      'critic-r1',
      'r1-f1',
      'verify-r1',
      'critic-r2',
      'report',
    ]);
    expect(repo.state.tasks.get('r1-f1').spawnedBy).toBe('critic-r1');

    const report = repo.state.research.finalReport;
    expect(report.rounds).toHaveLength(2);
    expect(report.rounds[0]).toMatchObject({
      gaps: ['Naps rest on a blog post'],
      followUps: [{ id: 'r1-f1', status: 'done' }],
    });
    expect(report.rounds[1].followUps).toEqual([]);

    // Labels come from evidence and scores.
    const byText = Object.fromEntries(
      Object.values(report.sections)
        .flat()
        .map((c) => [c.text, c]),
    );
    expect(report.sections.verified.map((c) => c.text).sort()).toEqual([
      'Naps improve memory in adults.',
      'Sleep consolidates memory.',
    ]);
    expect(report.sections.uncertain.map((c) => c.text)).toEqual(['Naps help memory.']);
    expect(byText['Naps help memory.'].notes).toEqual(['Critic: Blog source only']);
    expect(byText['Sleep consolidates memory.'].confidence).toBeGreaterThan(0.8);

    // The run was remembered.
    expect(store).toHaveLength(1);
    expect(store[0]).toMatchObject({
      researchId: expect.any(String),
      summary: 'Sleep consolidates memory; nap evidence is thinner.',
      topics: ['sleep', 'memory'],
    });
  });

  it('uses that memory in the next related run, and not in an unrelated one', async () => {
    const llm = makeLlm();
    const { service } = memoryStore(llm);
    const first = buildRun({ memory: service, llm });
    first.job.query = 'Does sleep help memory?';
    await first.orchestrator.start(first.job);

    const related = buildRun({ memory: service, llm });
    related.job.query = 'Do naps improve memory?';
    related.job.id = '507f1f77bcf86cd799439022';
    await related.orchestrator.start(related.job);

    expect(related.repo.state.research.memoriesUsed).toHaveLength(1);
    expect(related.repo.state.research.memoriesUsed[0].summary).toMatch(
      /Sleep consolidates memory/,
    );
    const plannerPrompt = llm.chatJson.mock.calls.find(
      ([{ messages }]) =>
        messages[1].content.includes('Do naps improve memory?') &&
        messages[0].content.includes('Planner'),
    )[0].messages[1].content;
    expect(plannerPrompt).toContain('Earlier research that may help');

    const unrelated = buildRun({ memory: service, llm });
    unrelated.job.query = 'What is a good coffee budget?';
    unrelated.job.id = '507f1f77bcf86cd799439033';
    await unrelated.orchestrator.start(unrelated.job);
    expect(unrelated.repo.state.research.memoriesUsed).toEqual([]);
  });

  it('still finishes with a report when the embedding model is down', async () => {
    const llm = makeLlm();
    llm.embed.mockRejectedValue(new Error('embeddings down'));
    const { service } = memoryStore(llm);
    const { run, repo } = buildRun({ memory: service, llm });
    await run();

    expect(repo.state.research.status).toBe('done');
    // Relevance is missing, so scores use credibility and freshness only.
    expect(repo.state.snapshot.sources.every((s) => s.relevance === null && s.score != null)).toBe(
      true,
    );
  });
});
