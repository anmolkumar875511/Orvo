import { MEMORY } from '../../config/constants.js';
import { Memory } from '../../models/Memory.js';

export const memoryRepo = {
  create: (data) => Memory.create(data),
  list: () => Memory.find().select('-embedding').sort({ createdAt: -1 }).lean(),
  candidates: () => Memory.find().sort({ createdAt: -1 }).limit(MEMORY.MAX_CANDIDATES).lean(),
  remove: (id) => Memory.findByIdAndDelete(id).select('_id').lean(),
};
