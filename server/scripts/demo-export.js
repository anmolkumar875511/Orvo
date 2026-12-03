// Saves a finished run to demo/runs/<name>.json.
//   npm --prefix server run demo:export -- <runId> <name>
import { connectDb, disconnectDb } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { demoRepo } from '../src/services/demo/demoRepo.js';
import { buildSnapshot, isValidSnapshotName } from '../src/services/demo/demoSnapshot.js';
import { writeSnapshot } from './demoFiles.js';

const [runId, name] = process.argv.slice(2);

const fail = (message) => {
  console.error(message);
  process.exitCode = 1;
};

const main = async () => {
  if (!runId || !name || !isValidSnapshotName(name)) {
    return fail(
      'Usage: npm --prefix server run demo:export -- <runId> <name>\nname: a-z, 0-9, dashes',
    );
  }
  if (!env.MONGO_URI) return fail('MONGO_URI is not set');

  await connectDb();
  const run = await demoRepo.load(runId);
  if (!run) return fail(`No run with id ${runId}`);
  if (run.research.status !== 'done') {
    return fail(`Run is "${run.research.status}". Save only runs that finished well.`);
  }

  const file = await writeSnapshot(name, buildSnapshot({ name, ...run }));
  console.log(`Saved ${run.events.length} events, ${run.claims.length} claims to ${file}`);
};

main()
  .catch((err) => fail(err.message))
  .finally(disconnectDb);
