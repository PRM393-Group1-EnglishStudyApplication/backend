import 'dotenv/config';
import { spawn } from 'node:child_process';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const databaseName = 'curriculum_seed_dry_run';
const mongod = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
  instanceOpts: [{ dbName: databaseName }],
});
const uri = mongod.getUri(databaseName);

try {
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/seed.ts'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: uri,
        SEED_EXPECTED_DATABASE: databaseName,
        SEED_EXPECTED_USER_COUNT: '0',
      },
      stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('exit', (code) => resolve(code ?? 1));
  });
  if (exitCode !== 0) throw new Error(`Dry-run seed exited with code ${exitCode}.`);

  const client = new MongoClient(uri);
  await client.connect();
  try {
    const db = client.db(databaseName);
    const expected = {
      courses: 16,
      units: 48,
      lessons: 192,
      vocabulary: 1536,
      exercises: 2880,
      exercise_options: 6144,
      achievements: 7,
      users: 0,
    };
    for (const [collection, count] of Object.entries(expected)) {
      const actual = await db.collection(collection).countDocuments();
      if (actual !== count) throw new Error(`Dry-run count mismatch for ${collection}: ${actual} != ${count}`);
    }
  } finally {
    await client.close();
  }

  console.log('MongoMemory dry-run seed passed all collection count checks.');
} finally {
  await mongod.stop();
}
