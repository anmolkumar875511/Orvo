import { CLAIM_STATUS } from '../../config/constants.js';

const TRACKING_PARAM = /^(utm_|fbclid$|gclid$|ref$)/i;

export const normalizeUrl = (url) => {
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) return url;
    parsed.hash = '';
    parsed.hostname = parsed.hostname.replace(/^www\./, '').toLowerCase();
    [...parsed.searchParams.keys()]
      .filter((key) => TRACKING_PARAM.test(key))
      .forEach((key) => parsed.searchParams.delete(key));
    parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return parsed.toString().replace(/^(https?:\/\/[^/?]+)\/(?=\?|$)/, '$1');
  } catch {
    return url;
  }
};

const claimKey = (text) => text.toLowerCase().replace(/\W+/g, ' ').trim();
const unique = (list) => [...new Set(list)];

// Shared state of one run. Agents never talk to each other: they read what earlier tasks
// produced and register sources and claims here. The orchestrator owns the instance.
export const createRunContext = ({
  runId = 'local',
  query = '',
  budget,
  publish,
  documents = [],
  memories = [],
} = {}) => {
  const sources = new Map();
  const sourceByUrl = new Map();
  const claims = new Map();
  const claimByText = new Map();
  const outputs = new Map();
  const sourceTasks = new Map();
  const critiques = [];

  const registerSource = (source) => {
    const key = normalizeUrl(source.url);
    if (sourceByUrl.has(key)) return sourceByUrl.get(key);

    const id = `s${sources.size + 1}`;
    sources.set(id, {
      id,
      url: source.url,
      title: source.title,
      domain: source.domain,
      publishedAt: source.publishedAt ?? null,
      snippet: source.snippet ?? '',
      credibility: null,
      relevance: null,
      freshness: null,
      score: null,
    });
    sourceByUrl.set(key, id);
    return id;
  };

  const getSource = (id) => sources.get(id);

  // Remember which task first found a source, so its score can use that task's goal.
  const tagSource = (id, taskId) => {
    if (sources.has(id) && !sourceTasks.has(id)) sourceTasks.set(id, taskId);
  };

  const setSourceScores = (id, scores) => {
    const source = sources.get(id);
    if (source) Object.assign(source, scores);
  };

  const emit = (type, payload, agent = null) => publish?.(type, { agent, payload });

  // New claims start as "uncertain" until the Fact Checker looks at them.
  const addClaim = ({ text, sourceIds = [], taskId = null, agent = null }) => {
    const key = claimKey(text);
    const valid = unique(sourceIds.filter((id) => sources.has(id)));

    if (claimByText.has(key)) {
      const existing = claims.get(claimByText.get(key));
      existing.sourceIds = unique([...existing.sourceIds, ...valid]);
      return structuredClone(existing);
    }

    const claim = {
      id: `c${claims.size + 1}`,
      text,
      status: CLAIM_STATUS.UNCERTAIN,
      confidence: valid.length ? 0.2 : 0.1,
      sourceIds: valid,
      taskId,
      agent,
      evidence: { for: [...valid], against: [] },
      notes: [],
    };
    claims.set(claim.id, claim);
    claimByText.set(key, claim.id);
    emit('claim:added', { id: claim.id, text, sourceIds: valid, taskId }, agent);
    return structuredClone(claim);
  };

  const updateClaim = (id, patch) => {
    const claim = claims.get(id);
    if (!claim) return null;
    Object.assign(claim, patch);
    return structuredClone(claim);
  };

  const getClaim = (id) => (claims.has(id) ? structuredClone(claims.get(id)) : null);

  const setOutput = (taskId, output, agent = null) =>
    outputs.set(taskId, { ...output, taskId, agent });
  const outputOf = (taskId) => outputs.get(taskId) ?? null;

  // What a task may read: the outputs of the tasks it depends on, or everything so far.
  const inputsFor = (task) => {
    const deps = task.dependsOn ?? [];
    const list = deps.length ? deps.map(outputOf) : [...outputs.values()];
    return list.filter(Boolean);
  };

  const addCritique = (entry) => {
    critiques.push(entry);
    return structuredClone(entry);
  };

  const updateCritique = (round, patch) => {
    const entry = critiques.find((c) => c.round === round);
    if (entry) Object.assign(entry, patch);
  };

  return {
    runId,
    query,
    budget,
    documents,
    memories,
    emit,
    registerSource,
    getSource,
    tagSource,
    sourceTask: (id) => sourceTasks.get(id) ?? null,
    setSourceScores,
    hasSource: (id) => sources.has(id),
    allSources: () => [...sources.values()].map((s) => ({ ...s })),
    addClaim,
    updateClaim,
    getClaim,
    allClaims: () => [...claims.values()].map((c) => structuredClone(c)),
    setOutput,
    outputOf,
    allOutputs: () => [...outputs.values()],
    addCritique,
    updateCritique,
    allCritiques: () => structuredClone(critiques),
    inputsFor,
  };
};
