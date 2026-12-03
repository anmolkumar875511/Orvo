import mongoose from 'mongoose';
import { RESEARCH_STATUS } from '../config/constants.js';

const researchSchema = new mongoose.Schema(
  {
    query: { type: String, required: true },
    documentIds: { type: [String], default: [] },
    status: {
      type: String,
      enum: Object.values(RESEARCH_STATUS),
      default: RESEARCH_STATUS.PLANNING,
      index: true,
    },
    plan: { type: mongoose.Schema.Types.Mixed, default: null },
    finalReport: { type: mongoose.Schema.Types.Mixed, default: null },
    round: { type: Number, default: 1 },
    rounds: { type: [mongoose.Schema.Types.Mixed], default: [] },
    memoriesUsed: { type: [mongoose.Schema.Types.Mixed], default: [] },
    usage: { type: mongoose.Schema.Types.Mixed, default: null },
    error: {
      type: new mongoose.Schema({ message: String, code: String }, { _id: false }),
      default: null,
    },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const Research = mongoose.models.Research ?? mongoose.model('Research', researchSchema);
