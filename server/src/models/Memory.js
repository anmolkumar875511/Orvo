import mongoose from 'mongoose';

const memorySchema = new mongoose.Schema({
  researchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Research',
    required: true,
    index: true,
  },
  query: { type: String, required: true },
  summary: { type: String, required: true },
  topics: { type: [String], default: [] },
  // An empty vector cannot be searched, so it is refused.
  embedding: {
    type: [Number],
    validate: { validator: (v) => v.length > 0, message: 'embedding must not be empty' },
  },
  createdAt: { type: Date, default: Date.now },
});

export const Memory = mongoose.models.Memory ?? mongoose.model('Memory', memorySchema);
