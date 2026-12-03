import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEMO_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../demo/runs',
);

export const writeSnapshot = async (name, snapshot) => {
  await mkdir(DEMO_DIR, { recursive: true });
  const file = path.join(DEMO_DIR, `${name}.json`);
  await writeFile(file, `${JSON.stringify(snapshot, null, 2)}\n`);
  return file;
};

export const readSnapshotFiles = async (names) => {
  const available = (await readdir(DEMO_DIR).catch(() => [])).filter((f) => f.endsWith('.json'));
  const wanted = names.length ? names.map((n) => `${n}.json`) : available;
  return Promise.all(
    wanted.map(async (file) => ({
      file,
      json: JSON.parse(await readFile(path.join(DEMO_DIR, file), 'utf8')),
    })),
  );
};
