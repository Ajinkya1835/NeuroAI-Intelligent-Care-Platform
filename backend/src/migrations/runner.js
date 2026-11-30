// One-time migrations.
//
// On every start the server calls runMigrations(). Each migration runs ONCE per database:
// when it finishes it is recorded in the `_migrations` collection, and on every later start it
// is skipped immediately ("runs once, then switches itself off"). A lock document stops two
// server instances from running the same migration at the same time.
//
// Every migration is also written to be safe to repeat (it only adds what is missing and never
// resets data), so a crash half-way through simply continues on the next start.
const os = require('os');
const mongoose = require('mongoose');
const config = require('../config');
const MIGRATIONS = require('./index');

const LOCK_ID = '_lock_';
const STALE_MS = 10 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function status(migrations = MIGRATIONS) {
  const col = mongoose.connection.db.collection('_migrations');
  const done = new Map((await col.find({ _id: { $ne: LOCK_ID } }).toArray()).map((d) => [d._id, d]));
  return migrations.map((m) => ({ id: m.id, description: m.description, appliedAt: done.get(m.id)?.appliedAt || null, result: done.get(m.id)?.result || null }));
}

async function acquireLock(col, owner, log) {
  for (let attempt = 0; attempt < 180; attempt++) {
    const now = new Date();
    try {
      await col.updateOne(
        { _id: LOCK_ID, $or: [{ lockedAt: { $lt: new Date(now - STALE_MS) } }, { lockedAt: null }] },
        { $set: { lockedAt: now, owner } },
        { upsert: true }
      );
      const lock = await col.findOne({ _id: LOCK_ID });
      if (lock && lock.owner === owner) return true;
    } catch (e) {
      if (e.code !== 11000) throw e; // 11000 = someone else holds a fresh lock
    }
    if (attempt === 0) log.log('[migrate] another server is running migrations, waiting...');
    await sleep(1000);
  }
  throw new Error('Timed out waiting for the migration lock.');
}

/**
 * @returns {Promise<{applied: string[], skipped: number}>}
 */
async function runMigrations({ log = console, migrations = MIGRATIONS } = {}) {
  const db = mongoose.connection.db;
  const col = db.collection('_migrations');
  const pendingIds = async () => {
    const done = new Set((await col.find({ _id: { $in: migrations.map((m) => m.id) } }).project({ _id: 1 }).toArray()).map((d) => d._id));
    return migrations.filter((m) => !done.has(m.id));
  };

  let pending = await pendingIds();
  if (!pending.length) {
    if (!config.isTest) log.log(`[migrate] all ${migrations.length} one-time migrations already applied, nothing to do`);
    return { applied: [], skipped: migrations.length };
  }

  const owner = `${os.hostname()}:${process.pid}:${Date.now()}`;
  await acquireLock(col, owner, log);
  const applied = [];
  try {
    pending = await pendingIds(); // another instance may have finished while we waited
    for (const m of pending) {
      const started = Date.now();
      log.log(`[migrate] running ${m.id}: ${m.description}`);
      let result;
      try {
        result = await m.up({ db, log, config });
      } catch (e) {
        log.error(`[migrate] ${m.id} FAILED: ${e.message}. Nothing was recorded, so it will retry on the next start.`);
        if (m.critical !== false) throw e;
        continue; // non-critical (demo data): keep the server running
      }
      await col.insertOne({ _id: m.id, description: m.description, appliedAt: new Date(), durationMs: Date.now() - started, result: result || null, host: owner });
      applied.push(m.id);
      log.log(`[migrate] ${m.id} done in ${Date.now() - started} ms${result ? ` ${JSON.stringify(result)}` : ''}`);
    }
  } finally {
    await col.deleteOne({ _id: LOCK_ID, owner });
  }
  return { applied, skipped: migrations.length - applied.length };
}

module.exports = { runMigrations, status, LOCK_ID };
