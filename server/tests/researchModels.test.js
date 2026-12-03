import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { AgentRun } from '../src/models/AgentRun.js';
import { Claim } from '../src/models/Claim.js';
import { Event } from '../src/models/Event.js';
import { Research } from '../src/models/Research.js';
import { Source } from '../src/models/Source.js';
import { Task } from '../src/models/Task.js';

const id = () => new mongoose.Types.ObjectId();
const errorsOf = (doc) => Object.keys(doc.validateSync()?.errors ?? {}).sort();

describe('models', () => {
  it('Research needs a query and a known status', () => {
    expect(errorsOf(new Research({}))).toEqual(['query']);
    expect(errorsOf(new Research({ query: 'q', status: 'weird' }))).toEqual(['status']);
    const ok = new Research({ query: 'q' });
    expect(ok.status).toBe('planning');
    expect(ok.round).toBe(1);
    expect(errorsOf(ok)).toEqual([]);
  });

  it('Research accepts every status the orchestrator uses', () => {
    for (const status of ['planning', 'running', 'critiquing', 'done', 'failed', 'cancelled']) {
      expect(errorsOf(new Research({ query: 'q', status }))).toEqual([]);
    }
  });

  it('Task needs a run, key and agent, and defaults to pending', () => {
    expect(errorsOf(new Task({}))).toEqual(['agent', 'key', 'researchId']);
    const task = new Task({ researchId: id(), key: 't1', agent: 'researcher' });
    expect(task.status).toBe('pending');
    expect(errorsOf(new Task({ researchId: id(), key: 't1', agent: 'x', status: 'nope' }))).toEqual(
      ['status'],
    );
  });

  it('Claim defaults to uncertain and rejects unknown statuses', () => {
    const claim = new Claim({ researchId: id(), key: 'c1', text: 'A fact' });
    expect(claim.status).toBe('uncertain');
    expect(claim.evidence).toEqual({ for: [], against: [] });
    expect(
      errorsOf(new Claim({ researchId: id(), key: 'c1', text: 'x', status: 'maybe' })),
    ).toEqual(['status']);
  });

  it('Source needs a url and leaves scores empty for Phase 6', () => {
    expect(errorsOf(new Source({ researchId: id(), key: 's1' }))).toEqual(['url']);
    const source = new Source({ researchId: id(), key: 's1', url: 'https://a.com' });
    expect([source.credibility, source.relevance, source.freshness, source.score]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it('Event only accepts the known event types', () => {
    const base = { researchId: id(), seq: 1 };
    expect(errorsOf(new Event({ ...base, type: 'plan:created' }))).toEqual([]);
    expect(errorsOf(new Event({ ...base, type: 'made:up' }))).toEqual(['type']);
  });

  it('AgentRun needs a run, task and agent', () => {
    expect(errorsOf(new AgentRun({}))).toEqual(['agent', 'researchId', 'taskKey']);
  });
});
