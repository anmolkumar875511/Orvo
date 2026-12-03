import { describe, expect, it } from 'vitest';
import { Summarizer } from '../src/services/agents/summarizer.js';
import { buildReport } from '../src/services/agents/report.js';
import { fakeTools, makeContext, scriptedLlm, source } from './helpers/agentKit.js';

const task = { id: 'sum', agent: 'summarizer', dependsOn: [] };

const seed = () => {
  const { context } = makeContext();
  [1, 2, 3, 4].forEach((n) => context.registerSource(source(n)));
  context.addClaim({ text: 'Verified fact.', sourceIds: ['s1', 's2'] });
  context.addClaim({ text: 'Disputed fact.', sourceIds: ['s1'] });
  context.addClaim({ text: 'Weak fact.', sourceIds: [] });
  context.updateClaim('c1', {
    status: 'verified',
    confidence: 0.7,
    evidence: { for: ['s1', 's2'], against: [] },
  });
  context.updateClaim('c2', {
    status: 'conflicting',
    confidence: 0.5,
    evidence: { for: ['s1'], against: ['s4'] },
  });
  context.setOutput('t3', { findings: 'Analysis text.' }, 'analyst');
  return context;
};

const output = {
  title: 'Sleep and memory',
  answer: 'Sleep helps memory [s1][s9]. Studies disagree on the size [s1, s4].',
  keyTakeaways: ['Sleep matters.'],
  limitations: ['Small studies.'],
};

describe('Summarizer', () => {
  it('writes a report whose sections come from code-labeled claims', async () => {
    const llm = scriptedLlm([output]);
    const agent = new Summarizer({ llm, tools: fakeTools() });

    const result = await agent.run(task, seed());
    const { report } = result;

    expect(report.title).toBe('Sleep and memory');
    expect(report.answer).toBe('Sleep helps memory [s1]. Studies disagree on the size [s1, s4].');
    expect(report.sections.verified.map((c) => c.id)).toEqual(['c1']);
    expect(report.sections.conflicting[0]).toMatchObject({
      id: 'c2',
      evidence: { against: ['s4'] },
    });
    expect(report.sections.uncertain.map((c) => c.id)).toEqual(['c3']);
    expect(result.notes).toEqual(['Small studies.']);
    expect(result.claims).toEqual([]);
  });

  it('lists only real sources that the answer or claims use', async () => {
    const agent = new Summarizer({ llm: scriptedLlm([output]), tools: fakeTools() });
    const { report } = await agent.run(task, seed());

    expect(report.sources.map((s) => s.id).sort()).toEqual(['s1', 's2', 's4']);
    expect(report.sources[0]).toHaveProperty('url');
  });

  it('gives the model claims grouped by status, with disagreeing sources and analyst notes', async () => {
    const llm = scriptedLlm([output]);
    await new Summarizer({ llm, tools: fakeTools() }).run(task, seed());

    const user = llm.calls[0][1].content;
    expect(user).toContain('VERIFIED:\n- Verified fact. (sources: s1, s2; confidence 0.7)');
    expect(user).toContain('disagreeing sources: s4');
    expect(user).toContain('UNCERTAIN:\n- Weak fact.');
    expect(user).toContain('Analyst notes:\n- (t3) Analysis text.');
    expect(llm.calls[0][0].content).not.toContain('# How to use tools');
  });

  it('works when no claims were found', async () => {
    const llm = scriptedLlm([{ title: 'No evidence', answer: 'Nothing was found.' }]);
    const result = await new Summarizer({ llm, tools: fakeTools() }).run(
      task,
      makeContext().context,
    );

    expect(result.report.sections).toEqual({ verified: [], conflicting: [], uncertain: [] });
    expect(result.report.sources).toEqual([]);
    expect(llm.calls[0][1].content).toContain('VERIFIED:\n(none)');
  });
});

describe('buildReport', () => {
  it('sorts each section by confidence', () => {
    const claim = (id, confidence) => ({
      id,
      text: id,
      status: 'verified',
      confidence,
      sourceIds: [],
      evidence: { for: [], against: [] },
      notes: [],
    });
    const report = buildReport({
      output: { title: 't', answer: 'a', keyTakeaways: [], limitations: [] },
      claims: [claim('c1', 0.7), claim('c2', 0.9)],
      getSource: () => null,
      hasSource: () => false,
    });
    expect(report.sections.verified.map((c) => c.id)).toEqual(['c2', 'c1']);
  });
});

describe('Summarizer: memory and critic input', () => {
  it('asks for a summary and topics and passes them into the report', async () => {
    const llm = scriptedLlm([
      { ...output, summary: 'Sleep helps memory.', topics: ['sleep', 'memory'] },
    ]);
    const result = await new Summarizer({ llm, tools: fakeTools() }).run(task, seed());

    expect(llm.calls[0][0].content).toContain('"summary"');
    expect(result.report.summary).toBe('Sleep helps memory.');
    expect(result.report.topics).toEqual(['sleep', 'memory']);
    expect(result.report.rounds).toEqual([]);
  });

  it('works when the model leaves the summary out', async () => {
    const result = await new Summarizer({ llm: scriptedLlm([output]), tools: fakeTools() }).run(
      task,
      seed(),
    );
    expect(result.report.summary).toBeNull();
    expect(result.report.topics).toEqual([]);
  });

  it('shows the open issues of the last Critic round', async () => {
    const llm = scriptedLlm([output]);
    const context = seed();
    context.addCritique({
      round: 1,
      taskId: 'critic-r1',
      gaps: ['Old gap'],
      conflicts: [],
      weakClaims: [],
      followUps: [],
    });
    context.addCritique({
      round: 2,
      taskId: 'critic-r2',
      gaps: ['No data on children'],
      conflicts: [{ description: 'A disagrees with B', claimIds: [] }],
      weakClaims: [],
      followUps: [],
    });
    await new Summarizer({ llm, tools: fakeTools() }).run(task, context);

    const user = llm.calls[0][1].content;
    expect(user).toContain('Open issues from the Critic (round 2)');
    expect(user).toContain('- Gap: No data on children');
    expect(user).toContain('- Conflict: A disagrees with B');
    expect(user).not.toContain('Old gap');
  });
});
