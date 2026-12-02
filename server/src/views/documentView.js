export const documentView = (doc) => ({
  id: String(doc._id ?? doc.id),
  name: doc.name,
  mimeType: doc.mimeType,
  size: doc.size,
  chunkCount: doc.chunkCount,
  uploadedAt: doc.uploadedAt,
});
