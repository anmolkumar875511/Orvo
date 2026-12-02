import { documentService } from '../services/documents/documentService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { documentView } from '../views/documentView.js';

// multer reads file names as latin1; restore the real UTF-8 name.
const cleanName = (name) => Buffer.from(name, 'latin1').toString('utf8').slice(0, 120);

export const upload = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Attach a file in the "file" field', 400, { code: 'FILE_REQUIRED' });
  }
  const doc = await documentService.ingest({
    name: cleanName(req.file.originalname),
    buffer: req.file.buffer,
    mimeType: req.file.mimetype,
  });
  res.status(201).json(documentView(doc));
});

export const list = asyncHandler(async (_req, res) => {
  const docs = await documentService.list();
  res.json(docs.map(documentView));
});

export const remove = asyncHandler(async (req, res) => {
  await documentService.remove(req.validated.params.id);
  res.status(204).end();
});
