import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema(
  { text: { type: String, required: true }, embedding: { type: [Number], required: true } },
  { _id: false },
);

const documentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  mimeType: { type: String, default: '' },
  size: { type: Number, default: 0 },
  chunkCount: { type: Number, default: 0 },
  chunks: { type: [chunkSchema], default: [] },
  uploadedAt: { type: Date, default: Date.now },
});

export const Document = mongoose.models.Document ?? mongoose.model('Document', documentSchema);
