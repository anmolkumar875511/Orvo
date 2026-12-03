import mongoose from 'mongoose';
import { TASK_STATUS } from '../config/constants.js';

const taskSchema = new mongoose.Schema({
  researchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Research',
    required: true,
    index: true,
  },
  key: { type: String, required: true },
  agent: { type: String, required: true },
  goal: { type: String, default: '' },
  dependsOn: { type: [String], default: [] },
  status: { type: String, enum: Object.values(TASK_STATUS), default: TASK_STATUS.PENDING },
  round: { type: Number, default: 1 },
  // The Critic task that asked for this one (follow-up tasks only).
  spawnedBy: { type: String, default: null },
  output: { type: mongoose.Schema.Types.Mixed, default: null },
  error: { type: String, default: null },
  startedAt: { type: Date, default: null },
  endedAt: { type: Date, default: null },
});

taskSchema.index({ researchId: 1, key: 1 });

export const Task = mongoose.models.Task ?? mongoose.model('Task', taskSchema);
