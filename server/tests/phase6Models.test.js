import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Memory } from '../src/models/Memory.js';
import { Research } from '../src/models/Research.js';
import { Task } from '../src/models/Task.js';
import { graphView, researchView } from '../src/views/researchView.js';
import { memoryView } from '../src/views/memoryView.js';

const id = () => new mongoose.Types.ObjectId();
const errorsOf = (doc) => Object.keys(doc.validateSync()?.errors ?? {}).sort();

describe('Phase 6 models', () => {
  it('Memory needs a run, question, summary and embedding', () => {
    expect(errorsOf(new Memory({}))).toEqual(['embedding', 'query', 'researchId', 'summary']);
    const ok = new Memory({ researchId: id(), query: 'q', summary: 's', embedding: [0.1] });
    expect(ok.topics).toEqual([]);
    expect(errorsOf(ok)).toEqual([]);
  });

  it('Research keeps rounds and the memories it used', () => {
    const research = new Research({ query: 'q' });
    expect(research.rounds).toEqual([]);
    expect(research.memoriesUsed).toEqual([]);
  });

  it('Task knows which Critic task asked for it', () => {
    const task = new Task({
      researchId: id(),
      key: 'r1-f1',
      agent: 'researcher',
      spawnedBy: 'critic-r1',
    });
    expect(task.spawnedBy).toBe('critic-r1');
    expect(new Task({ researchId: id(), key: 't1', agent: 'researcher' }).spawnedBy).toBeNull();
  });
});

describe('Phase 6 views', () => {
  const base = {
    _id: id(),
    query: 'q',
    status: 'done',
    round: 2,
    createdAt: new Date(),
    finishedAt: new Date(),
  };

  it('research view includes rounds, memories used, source scores and follow-up links', () => {
    const view = researchView({
      research: { ...base, rounds: [{ round: 1 }], memoriesUsed: [{ id: 'm1' }] },
      tasks: [
        {
          key: 'r1-f1',
          agent: 'researcher',
          goal: 'g',
          dependsOn: [],
          spawnedBy: 'critic-r1',
          status: 'done',
          round: 1,
        },
      ],
      claims: [],
      sources: [
        {
          key: 's1',
          url: 'https://a.com',
          title: 'A',
          domain: 'a.com',
          snippet: '',
          credibility: 0.9,
          relevance: 0.8,
          freshness: 0.5,
          score: 0.78,
        },
      ],
    });

    expect(view.rounds).toEqual([{ round: 1 }]);
    expect(view.memoriesUsed).toEqual([{ id: 'm1' }]);
    expect(view.tasks[0].spawnedBy).toBe('critic-r1');
    expect(view.sources[0]).toMatchObject({
      credibility: 0.9,
      relevance: 0.8,
      freshness: 0.5,
      score: 0.78,
    });
  });

  it('defaults are safe for runs saved before Phase 6', () => {
    const view = researchView({
      research: base,
      tasks: [
        { key: 't1', agent: 'researcher', goal: 'g', dependsOn: [], status: 'done', round: 1 },
      ],
      claims: [],
      sources: [{ key: 's1', url: 'https://a.com', title: 'A', domain: 'a.com', snippet: '' }],
    });
    expect(view.rounds).toEqual([]);
    expect(view.memoriesUsed).toEqual([]);
    expect(view.tasks[0].spawnedBy).toBeNull();
    expect(view.sources[0].score).toBeNull();
  });

  it('graph view links dependencies, and follow-ups to the Critic that asked', () => {
    const graph = graphView([
      { key: 't1', agent: 'researcher', goal: 'a', dependsOn: [], status: 'done', round: 1 },
      {
        key: 'r1-f1',
        agent: 'researcher',
        goal: 'b',
        dependsOn: [],
        spawnedBy: 'critic-r1',
        status: 'running',
        round: 1,
      },
    ]);
    expect(graph.edges).toEqual([{ from: 'critic-r1', to: 'r1-f1', kind: 'followup' }]);
    expect(graph.nodes[1]).toEqual({
      id: 'r1-f1',
      agent: 'researcher',
      goal: 'b',
      status: 'running',
      round: 1,
    });
  });

  it('memory view is clean', () => {
    expect(
      memoryView({
        _id: 'abc',
        researchId: 'def',
        query: 'q',
        summary: 's',
        topics: [],
        createdAt: null,
        embedding: [1],
      }),
    ).toEqual({
      id: 'abc',
      researchId: 'def',
      query: 'q',
      summary: 's',
      topics: [],
      createdAt: null,
    });
  });
});
