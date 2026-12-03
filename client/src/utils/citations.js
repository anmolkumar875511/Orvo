const CITATION = /\[(s\d+(?:\s*,\s*s\d+)*)\]/g;

// "Fact [s1][s2, s4]." -> ["Fact ", { ids: ["s1"] }, { ids: ["s2"] }, { ids: ["s4"] }, "."]
export const splitCitations = (text) => {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(CITATION)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    match[1].split(/\s*,\s*/).forEach((id) => parts.push({ ids: [id] }));
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
};
