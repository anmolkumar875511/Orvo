import mongoose from 'mongoose';
import { CLAIM_STATUS } from '../config/constants.js';

const claimSchema = new mongoose.Schema({
  researchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Research',
    required: true,
    index: true,
  },
  key: { type: String, required: true },
  text: { type: String, required: true },
  status: { type: String, enum: Object.values(CLAIM_STATUS), default: CLAIM_STATUS.UNCERTAIN },
  confidence: { type: Number, default: 0 },
  sourceIds: { type: [String], default: [] },
  supportingTaskIds: { type: [String], default: [] },
  evidence: { type: mongoose.Schema.Types.Mixed, default: () => ({ for: [], against: [] }) },
  criticNotes: { type: [String], default: [] },
});

export const Claim = mongoose.models.Claim ?? mongoose.model('Claim', claimSchema);
