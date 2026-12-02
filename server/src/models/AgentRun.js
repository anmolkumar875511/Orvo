import mongoose from 'mongoose';

const agentRunSchema = new mongoose.Schema({
  researchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Research',
    required: true,
    index: true,
  },
  taskKey: { type: String, required: true },
  agent: { type: String, required: true },
  toolCalls: { type: [mongoose.Schema.Types.Mixed], default: [] },
  usage: { type: mongoose.Schema.Types.Mixed, default: null },
  tokensUsed: { type: Number, default: 0 },
  error: { type: String, default: null },
});

export const AgentRun = mongoose.models.AgentRun ?? mongoose.model('AgentRun', agentRunSchema);
