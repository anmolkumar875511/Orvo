import path from 'node:path';
import { PDFParse } from 'pdf-parse';
import { AppError } from '../../utils/AppError.js';

const PDF_MAGIC = '%PDF';

const fromPdf = async (buffer) => {
  if (buffer.subarray(0, 4).toString('latin1') !== PDF_MAGIC) {
    throw new AppError('File is not a valid PDF', 422, { code: 'BAD_FILE' });
  }
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const { text } = await parser.getText();
    return text;
  } catch (err) {
    throw new AppError(`Could not read PDF: ${err.message}`, 422, { code: 'BAD_FILE' });
  } finally {
    await parser.destroy();
  }
};

export const extractText = async ({ buffer, name }) => {
  const ext = path.extname(name).toLowerCase();
  const raw = ext === '.pdf' ? await fromPdf(buffer) : buffer.toString('utf8');
  // eslint-disable-next-line no-control-regex
  return raw.replace(/\u0000/g, '').trim();
};
