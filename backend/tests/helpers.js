// Shared test setup: a throwaway MongoDB (mongodb-memory-server) per test file.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-'.padEnd(48, 'x');
process.env.DEMO_DATA = 'true';
process.env.DEFAULT_TIMEZONE = 'Asia/Kolkata';
delete process.env.OPENROUTER_API_KEY;

const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const { connect, ensureIndexes, mongoose } = require('../src/db');

let mongod;

async function start() {
  mongod = await MongoMemoryServer.create();
  await connect(mongod.getUri('neuroai-test'));
  await ensureIndexes({ warn: () => {} });
  const { createApp } = require('../src/app');
  return createApp();
}

async function stop() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

async function reset() {
  for (const c of await mongoose.connection.db.collections()) await c.deleteMany({});
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

let counter = 0;
async function register(app, role, name = `${role} ${++counter}`) {
  const email = `${role}${Date.now()}${++counter}@test.example`;
  const res = await request(app).post('/api/auth/register').send({ name, email, password: 'Passw0rd!', role, timezone: 'Asia/Kolkata' });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.token, user: res.body.user, email, password: 'Passw0rd!' };
}

async function addChild(app, parent, body = {}) {
  const res = await request(app).post('/api/children').set(auth(parent.token)).send({ name: 'Test Child', dob: '2020-01-15', ...body });
  if (res.status !== 201) throw new Error(`addChild failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

async function grant(app, parent, childId, therapist) {
  const res = await request(app).post(`/api/children/${childId}/team`).set(auth(parent.token)).send({ email: therapist.email });
  if (res.status !== 201) throw new Error(`grant failed: ${res.status} ${JSON.stringify(res.body)}`);
}

module.exports = { start, stop, reset, auth, register, addChild, grant, request, mongoose };

