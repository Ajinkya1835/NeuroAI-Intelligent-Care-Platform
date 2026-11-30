// Optional local MongoDB for development when MongoDB is not installed.
// Uses the mongodb-memory-server dev dependency (downloads the MongoDB binary once) and keeps
// the data in backend/.dev-db between runs. Point the API at it with:
//   MONGO_URI=mongodb://127.0.0.1:27018/neuroai
// Usage: npm run dev:db  (Ctrl+C to stop; data is kept)
const fs = require('fs');
const path = require('path');

// use the binary that `npm install` already cached for the tests, whatever the current folder
process.env.MONGOMS_DOWNLOAD_DIR = process.env.MONGOMS_DOWNLOAD_DIR || path.join(__dirname, '..', 'node_modules', '.cache', 'mongodb-memory-server');
const { MongoMemoryServer } = require('mongodb-memory-server');

(async () => {
  const dbPath = path.join(__dirname, '..', '.dev-db');
  fs.mkdirSync(dbPath, { recursive: true });
  const port = Number(process.env.DEV_DB_PORT) || 27018;
  // same MongoDB version as the tests (backend/package.json "config"), whatever the current folder
  const version = require('../package.json').config.mongodbMemoryServer.version;
  const server = await MongoMemoryServer.create({ binary: { version }, instance: { port, dbPath, storageEngine: 'wiredTiger' } });
  console.log(`[dev-db] MongoDB ready at mongodb://127.0.0.1:${port}/neuroai (data kept in backend/.dev-db)`);
  const stop = async () => { await server.stop({ doCleanup: false }); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})().catch((e) => { console.error('[dev-db] failed to start:', e.message); process.exit(1); });
