import { Document } from '../../models/Document.js';

export const documentRepo = {
  create: (data) => Document.create(data),
  list: () => Document.find().select('-chunks').sort({ uploadedAt: -1 }).lean(),
  chunksFor: (ids) =>
    Document.find(ids?.length ? { _id: { $in: ids } } : {})
      .select('name chunks')
      .lean(),
  remove: (id) => Document.findByIdAndDelete(id).select('_id').lean(),
};
