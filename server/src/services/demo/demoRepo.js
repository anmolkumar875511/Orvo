import { AgentRun } from '../../models/AgentRun.js';
import { Claim } from '../../models/Claim.js';
import { Event } from '../../models/Event.js';
import { Research } from '../../models/Research.js';
import { Source } from '../../models/Source.js';
import { Task } from '../../models/Task.js';

const CHILDREN = {
  tasks: Task,
  claims: Claim,
  sources: Source,
  agentRuns: AgentRun,
  events: Event,
};

// Reads and writes whole runs, for saving the demo runs and loading them again.
export const demoRepo = {
  load: async (id) => {
    const research = await Research.findById(id).lean();
    if (!research) return null;

    const entries = await Promise.all(
      Object.entries(CHILDREN).map(async ([key, Model]) => [
        key,
        await Model.find({ researchId: id }).sort({ _id: 1 }).lean(),
      ]),
    );
    return { research, ...Object.fromEntries(entries) };
  },

  // Replaces the run if it already exists, so importing twice is safe. The model constructor
  // casts the strings in the file back to ObjectIds and Dates, and keeps the saved ids.
  save: async (snapshot) => {
    const cast = (Model, row) => new Model(row).toObject();

    const research = cast(Research, snapshot.research);
    await Research.collection.replaceOne({ _id: research._id }, research, { upsert: true });

    for (const [key, Model] of Object.entries(CHILDREN)) {
      await Model.collection.deleteMany({ researchId: research._id });
      const docs = snapshot[key].map((row) => cast(Model, row));
      if (docs.length) await Model.collection.insertMany(docs);
    }
    return String(research._id);
  },
};
