import { DOCUMENTS } from '../../config/constants.js';
import { AppError } from '../../utils/AppError.js';
import { chunkText } from '../../utils/chunkText.js';
import { topKBySimilarity } from '../../utils/cosine.js';
import { makeSource } from '../../utils/source.js';
import { llmClient } from '../llm/llmClient.js';
import { documentRepo } from './documentRepo.js';
import { extractText } from './extractText.js';

const MAX_RESULT_TEXT = 1200;

export const createDocumentService = ({
  repo = documentRepo,
  llm = llmClient,
  extract = extractText,
} = {}) => {
  const embedAll = async (texts) => {
    const vectors = [];
    for (let i = 0; i < texts.length; i += DOCUMENTS.EMBED_BATCH) {
      vectors.push(...(await llm.embed(texts.slice(i, i + DOCUMENTS.EMBED_BATCH))));
    }
    if (vectors.length !== texts.length) {
      throw new AppError('Embedding count does not match chunk count', 502, {
        code: 'LLM_ERROR',
      });
    }
    return vectors;
  };

  const ingest = async ({ name, buffer, mimeType = '' }) => {
    const text = await extract({ buffer, name });
    const texts = chunkText(text, { size: DOCUMENTS.CHUNK_SIZE, overlap: DOCUMENTS.CHUNK_OVERLAP });

    if (!texts.length) {
      throw new AppError('No readable text found in this file (is it a scanned PDF?)', 422, {
        code: 'EMPTY_DOCUMENT',
      });
    }
    if (texts.length > DOCUMENTS.MAX_CHUNKS) {
      throw new AppError(
        `Document is too long: ${texts.length} chunks, the limit is ${DOCUMENTS.MAX_CHUNKS}`,
        413,
        { code: 'DOCUMENT_TOO_LONG' },
      );
    }

    const vectors = await embedAll(texts);
    return repo.create({
      name,
      mimeType,
      size: buffer.length,
      chunkCount: texts.length,
      chunks: texts.map((chunk, i) => ({ text: chunk, embedding: vectors[i] })),
    });
  };

  const list = () => repo.list();

  const remove = async (id) => {
    const removed = await repo.remove(id);
    if (!removed) throw new AppError('Document not found', 404, { code: 'NOT_FOUND' });
  };

  // Loads every chunk of the chosen documents and ranks them in memory. Fine for a few
  // documents; move to a vector index if the library grows large.
  const search = async ({ query, topK = DOCUMENTS.DEFAULT_TOP_K, documentIds }) => {
    const docs = await repo.chunksFor(documentIds);
    const items = docs.flatMap((doc) =>
      doc.chunks.map((chunk, chunkIndex) => ({
        documentId: String(doc._id),
        documentName: doc.name,
        chunkIndex,
        text: chunk.text,
        embedding: chunk.embedding,
      })),
    );
    if (!items.length) return [];

    const [queryVector] = await llm.embed([query]);
    return topKBySimilarity(queryVector, items, {
      k: topK,
      minScore: DOCUMENTS.MIN_SCORE,
      getVector: (item) => item.embedding,
    }).map(({ item, score }) => ({
      ...makeSource({
        url: `document://${item.documentId}#${item.chunkIndex}`,
        title: item.documentName,
        domain: 'uploaded document',
        snippet: item.text,
        maxSnippet: MAX_RESULT_TEXT,
      }),
      documentId: item.documentId,
      chunkIndex: item.chunkIndex,
      score: Number(score.toFixed(4)),
    }));
  };

  return { ingest, list, remove, search };
};

export const documentService = createDocumentService();
