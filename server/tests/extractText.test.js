import { describe, expect, it } from 'vitest';
import { extractText } from '../src/services/documents/extractText.js';

// Smallest valid one-page PDF with the text "Hello Orvo PDF".
const makePdf = (text) => {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const stream = `BT /F1 18 Tf 20 50 Td (${text}) Tj ET`;
  objects[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => {
    pdf += `${String(o).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
};

describe('extractText', () => {
  it('reads plain text and markdown as UTF-8', async () => {
    expect(await extractText({ buffer: Buffer.from('  héllo\u0000 '), name: 'a.txt' })).toBe(
      'héllo',
    );
    expect(await extractText({ buffer: Buffer.from('# Title'), name: 'README.MD' })).toBe(
      '# Title',
    );
  });

  it('reads text from a PDF', async () => {
    const text = await extractText({ buffer: makePdf('Hello Orvo PDF'), name: 'doc.pdf' });
    expect(text).toContain('Hello Orvo PDF');
  });

  it('rejects a file named .pdf that is not a PDF', async () => {
    await expect(
      extractText({ buffer: Buffer.from('plain text'), name: 'fake.pdf' }),
    ).rejects.toMatchObject({ statusCode: 422, code: 'BAD_FILE' });
  });

  it('rejects a broken PDF with a clear error', async () => {
    await expect(
      extractText({ buffer: Buffer.from('%PDF-1.4\ngarbage'), name: 'broken.pdf' }),
    ).rejects.toMatchObject({ statusCode: 422, code: 'BAD_FILE' });
  });
});
