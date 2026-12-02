const splitLong = (text, size) => {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  const parts = [];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > size) {
      if (current.trim()) parts.push(current.trim());
      current = '';
      for (let i = 0; i < sentence.length; i += size)
        parts.push(sentence.slice(i, i + size).trim());
    } else if (current.length + sentence.length > size) {
      parts.push(current.trim());
      current = sentence;
    } else {
      current += sentence;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts.filter(Boolean);
};

// Last `n` characters of a chunk, cut at a word boundary.
const tail = (text, n) => {
  const part = text.slice(-n);
  const space = part.indexOf(' ');
  return space > 0 ? part.slice(space + 1) : part;
};

// Packs paragraphs into chunks of about `size` characters. Each chunk after the first
// starts with a short tail of the previous one, so context is not lost at the cut.
export const chunkText = (text, { size = 800, overlap = 100 } = {}) => {
  if (overlap >= size) throw new RangeError('overlap must be smaller than size');

  const pieces = String(text)
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .flatMap((paragraph) => (paragraph.length > size ? splitLong(paragraph, size) : [paragraph]));

  const chunks = [];
  let current = '';
  for (const piece of pieces) {
    if (current && current.length + piece.length + 1 > size) {
      chunks.push(current);
      current = '';
    }
    current = current ? `${current} ${piece}` : piece;
  }
  if (current) chunks.push(current);

  if (!overlap) return chunks;
  return chunks.map((chunk, i) => (i === 0 ? chunk : `${tail(chunks[i - 1], overlap)} ${chunk}`));
};
