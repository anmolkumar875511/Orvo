// Loads saved demo runs into the database. Safe to run again.
//   npm --prefix server run demo:import            (all files in demo/runs)
//   npm --prefix server run demo:import -- <name>  (one file)
import { connectDb, disconnectDb } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { demoRepo } from '../src/services/demo/demoRepo.js';
import { parseSnapshot } from '../src/services/demo/demoSnapshot.js';
import { readSnapshotFiles } from './demoFiles.js';

const main = async () => {
  if (!env.MONGO_URI) throw new Error('MONGO_URI is not set');

  const files = await readSnapshotFiles(process.argv.slice(2));
  if (!files.length) throw new Error('No saved runs found in demo/runs');

  const snapshots = files.map(({ file, json }) => {
    try {
      return parseSnapshot(json);
    } catch (err) {
      throw new Error(`${file}: ${err.message}`, { cause: err });
    }
  });

  await connectDb();
  for (const snapshot of snapshots) {
    const id = await demoRepo.save(snapshot);
    console.log(`${snapshot.name}: /research/${id}`);
  }
};

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(disconnectDb);
