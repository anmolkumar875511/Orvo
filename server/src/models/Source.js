import mongoose from 'mongoose';

const sourceSchema = new mongoose.Schema({
  researchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Research',
    required: true,
    index: true,
  },
  key: { type: String, required: true },
  url: { type: String, required: true },
  title: { type: String, default: '' },
  domain: { type: String, default: '' },
  publishedAt: { type: Date, default: null },
  snippet: { type: String, default: '' },
  // Filled in Phase 6 (source scoring).
  credibility: { type: Number, default: null },
  relevance: { type: Number, default: null },
  freshness: { type: Number, default: null },
  score: { type: Number, default: null },
});

export const Source = mongoose.models.Source ?? mongoose.model('Source', sourceSchema);
