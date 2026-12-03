// Numbers the sources 1, 2, 3 ... in the order the answer first cites them. Sources that
// only the claims use come after, by their original label.
export const buildReferences = ({ answer = '', sources = [] }) => {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const order = [];
  const seen = new Set();

  for (const [id] of answer.matchAll(/\bs\d+\b/g)) {
    if (byId.has(id) && !seen.has(id)) {
      seen.add(id);
      order.push(byId.get(id));
    }
  }
  const labelNumber = (s) => Number(s.id.slice(1));
  const rest = sources
    .filter((s) => !seen.has(s.id))
    .sort((a, b) => labelNumber(a) - labelNumber(b));

  const list = [...order, ...rest].map((source, i) => ({ number: i + 1, source }));
  const numbers = new Map(list.map(({ number, source }) => [source.id, number]));
  return { list, numberOf: (id) => numbers.get(id) ?? null };
};
