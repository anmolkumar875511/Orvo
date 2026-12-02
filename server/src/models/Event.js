import mongoose from 'mongoose';
import { EVENT_TYPES } from '../config/constants.js';

const eventSchema = new mongoose.Schema({
  researchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Research', required: true },
  seq: { type: Number, required: true },
  type: { type: String, enum: EVENT_TYPES, required: true },
  agent: { type: String, default: null },
  payload: { type: mongoose.Schema.Types.Mixed, default: {} },
  ts: { type: Date, default: Date.now },
});

eventSchema.index({ researchId: 1, seq: 1 });

export const Event = mongoose.models.Event ?? mongoose.model('Event', eventSchema);
