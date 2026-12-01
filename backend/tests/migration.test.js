// The one-time migrations against a database that looks exactly like a v1 install.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { start, stop, reset, request, mongoose } = require('./helpers');
const { runMigrations, status, LOCK_ID } = require('../src/migrations/runner');
const { ensureDemo, LEGACY_DEMO_PARENTS } = require('../src/seed/demo');
const M = require('../src/models');

const quiet = { log() {}, warn() {}, error() {} };
let app;
before(async () => { app = await start(); });
after(stop);

const oid = () => new mongoose.Types.ObjectId();
const col = (name) => mongoose.connection.db.collection(name);

async function counts() {
  const out = {};
  for (const c of await mongoose.connection.db.collections()) if (!c.collectionName.startsWith('_')) out[c.collectionName] = await c.countDocuments();
  return out;
}

async function seedV1() {
  // a v1 database has no unique index on routine logs yet
  await col('routinelogs').dropIndexes().catch(() => {});
  const hash = await bcrypt.hash('password123', 4);
  const goon = oid(), aj = oid(), may = oid(), neha = oid(), real = oid();
  await col('users').insertMany([
    { _id: goon, name: 'Goon Sharma', email: 'goon@example.com', passwordHash: hash, role: 'parent' },
    { _id: aj, name: 'Dr. Ajinkya', email: 'dr.ajinkya@neurocare.com', passwordHash: hash, role: 'therapist' },
    { _id: may, name: 'May Parker', email: 'may.parker@example.com', passwordHash: hash, role: 'parent' },
    { _id: neha, name: 'Neha Mehta', email: 'neha.mehta@example.com', passwordHash: hash, role: 'parent' },
    { _id: real, name: 'Real Parent', email: 'real.parent@family.test', passwordHash: hash, role: 'parent' }
  ]);
  const somik = oid(), peter = oid(), aarav = oid(), realKid = oid();
  await col('children').insertMany([
    { _id: somik, parentId: goon, name: 'Somik Sharma', dob: new Date('2020-03-14'), interests: ['Trains'], primaryTriggers: ['Loud Noise / Crowds'], calmingStrategies: ['Weighted Blanket'], grants: [aj] },
    { _id: peter, parentId: may, name: 'Peter Parker', dob: new Date('2019-08-10'), grants: [aj] },
    { _id: aarav, parentId: neha, name: 'Aarav Mehta', dob: new Date('2021-01-09'), grants: [aj] },
    { _id: realKid, parentId: real, name: 'Real Kid', dob: new Date('2018-05-05'), calmingStrategies: ['Music'], grants: [] }
  ]);
  const routine = oid();
  await col('routines').insertOne({ _id: routine, childId: somik, title: 'Morning Visual Schedule', scheduleTime: '07:30', completed: true });
  await col('routinelogs').insertMany([
    { routineId: routine, date: '2026-10-01', status: 'completed' },
    { routineId: routine, date: '2026-10-01', status: 'skipped' },
    { routineId: oid(), date: '2026-10-01', status: 'completed' } // orphan
  ]);
  await col('notes').insertMany([
    { childId: somik, author: 'Dr. Ajinkya', authorRole: 'Therapist', ts: new Date('2026-10-02'), text: 'Old shared note' },
    { childId: realKid, author: 'Real Parent', authorRole: 'Parent', ts: new Date('2026-10-02'), text: 'Real family note' }
  ]);
  const goal = oid();
  await col('goals').insertOne({ _id: goal, childId: somik, area: 'Sensory Regulation', title: 'Use headphones', targetScore: 80, currentScore: 0 });
  await col('progresses').insertMany([
    { childId: somik, area: 'Sensory Regulation', score: 55, obs: 'Therapist review: uses headphones with one reminder.', ts: new Date('2026-10-05') },
    { childId: somik, area: 'Colors', score: 83, obs: 'Worksheet "Colors Around Me": 5/6', ts: new Date('2026-10-06') }
  ]);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100, 7)]);
  await col('teachingsubmissions').insertOne({ childId: somik, parentId: goon, moduleSlug: 'early-learning-foundations', worksheetId: 'colors', score: 5, max: 6, percent: 83, marks: [], file: { data: png, mime: 'image/png', name: 'sheet.png' } });
  await col('episodes').insertMany([
    { childId: peter, ts: new Date('2026-10-01'), intensity: 3, trigger: 'Noise' },
    { childId: somik, ts: new Date('2026-09-20'), intensity: 4, trigger: 'Loud Noise / Crowds' },
    { childId: realKid, ts: new Date('2026-10-03'), intensity: 2, trigger: 'Transitions' }
  ]);
  return { goon, aj, real, somik, peter, aarav, realKid, routine, goal, pngLength: png.length };
}

test('v1 database is upgraded once, demo families cleaned up, real data untouched', { timeout: 60000 }, async () => {
  await reset();
  const ids = await seedV1();
  const first = await runMigrations({ log: quiet });
  assert.deepEqual(first.applied, ['2026-11-001-v2-schema', '2026-11-002-demo-data']);
  assert.equal(await col('_migrations').countDocuments({ _id: LOCK_ID }), 0, 'migration lock is released');

  // schema upgrade
  const users = await col('users').find({}).toArray();
  assert.ok(users.every((u) => u.timezone && u.tokenVersion === 0));
  const realKid = await col('children').findOne({ _id: ids.realKid });
  assert.deepEqual(realKid.calmPlan.helps, ['Music'], 'calm plan starts from recorded strategies');
  assert.equal(realKid.aiEnabled, false);
  assert.equal(await col('notes').countDocuments({ visibility: { $exists: false } }), 0);
  assert.equal(await col('routines').countDocuments({ completed: { $exists: true } }), 0);
  const logs = await col('routinelogs').find({ routineId: ids.routine, date: '2026-10-01' }).toArray();
  assert.equal(logs.length, 1, 'same-day duplicates merged');
  assert.equal(String(logs[0].childId), String(ids.somik));
  const review = await col('progresses').findOne({ obs: /^Therapist review/ });
  assert.equal(review.source, 'therapist');
  assert.equal(String(review.goalId), String(ids.goal), 'review linked to its goal');
  assert.equal((await col('progresses').findOne({ obs: /^Worksheet "Colors/ })).source, 'worksheet');
  const goal = await col('goals').findOne({ _id: ids.goal });
  assert.equal(goal.status, 'active');
  assert.equal(goal.currentScore, undefined);
  const sub = await col('teachingsubmissions').findOne({ worksheetId: 'colors', childId: ids.somik, fileId: { $exists: true } });
  assert.equal(sub.file, undefined);
  const griddfs = await col('uploads.files').findOne({ _id: sub.fileId });
  assert.equal(griddfs.length, ids.pngLength, 'file moved to GridFS intact');

  // demo clean-up: only the 2 demo accounts remain, real family untouched
  assert.equal(await col('users').countDocuments({ email: { $in: LEGACY_DEMO_PARENTS } }), 0);
  assert.equal(await col('children').countDocuments({ _id: { $in: [ids.peter, ids.aarav] } }), 0);
  assert.equal(await col('episodes').countDocuments({ childId: ids.peter }), 0);
  assert.ok(await col('users').findOne({ email: 'real.parent@family.test' }));
  assert.ok(await col('children').findOne({ _id: ids.realKid }));
  assert.equal(await col('episodes').countDocuments({ childId: ids.realKid }), 1);
  assert.equal(await col('notes').countDocuments({ childId: ids.realKid }), 1);
  const demoUsers = await col('users').find({ email: { $in: ['goon@example.com', 'dr.ajinkya@neurocare.com'] } }).toArray();
  assert.equal(demoUsers.length, 2);
  const demoParent = demoUsers.find((u) => u.role === 'parent');
  const demoTherapist = demoUsers.find((u) => u.role === 'therapist');
  assert.equal(demoParent.email, 'goon@example.com');
  assert.equal(demoTherapist.email, 'dr.ajinkya@neurocare.com');
  const demoChildren = await M.Child.find({ parentId: demoParent._id }).select('_id').lean();
  assert.equal(demoChildren.length, 2);
  assert.equal(await M.ActivityPlan.countDocuments({ childId: { $in: demoChildren.map((c) => c._id) } }), 4);
  assert.ok(await bcrypt.compare('password123', demoParent.passwordHash), 'migration preserves the existing demo password');

  // A second migration run and explicit seed must not duplicate data.
  const before = await counts();
  const second = await runMigrations({ log: quiet });
  assert.deepEqual(second.applied, []);
  assert.equal(second.skipped, 2);
  await ensureDemo({ log: () => {} });
  assert.deepEqual(await counts(), before);
});

test('a failed migration is not recorded and can be retried', async () => {
  await reset();
  let attempts = 0;
  const migrations = [{
    id: 'test-retryable-migration',
    description: 'temporary failure test',
    up: async () => {
      attempts++;
      if (attempts === 1) throw new Error('temporary failure');
      return { inserted: true };
    }
  }];

  await assert.rejects(runMigrations({ migrations, log: quiet }), /temporary failure/);
  assert.equal(await col('_migrations').countDocuments({ _id: migrations[0].id }), 0);
  assert.equal(await col('_migrations').countDocuments({ _id: LOCK_ID }), 0, 'lock is released after failure');

  const retried = await runMigrations({ migrations, log: quiet });
  assert.deepEqual(retried.applied, [migrations[0].id]);
  assert.deepEqual((await status(migrations))[0].result, { inserted: true });
});
