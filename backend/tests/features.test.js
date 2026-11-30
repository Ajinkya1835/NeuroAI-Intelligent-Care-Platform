const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, reset, auth, register, addChild, grant, request } = require('./helpers');
const { todayKey } = require('../src/lib/dates');

let app, parent, therapist, child;
before(async () => { app = await start(); });
beforeEach(async () => {
  await reset();
  parent = await register(app, 'parent');
  therapist = await register(app, 'therapist', 'Target Therapist');
  child = await addChild(app, parent, { name: 'Feature Child' });
  await grant(app, parent, child._id, therapist);
});
after(stop);

test('routine API returns the week shape and records today against the child timezone', async () => {
  const today = todayKey(child.timezone);
  const create = await request(app).post(`/api/children/${child._id}/routines`).set(auth(parent.token)).send({ title: 'Morning steps' });
  assert.equal(create.status, 201);

  const log = await request(app).put(`/api/routines/${create.body._id}/log`).set(auth(parent.token)).send({ status: 'completed' });
  assert.equal(log.status, 200);
  const week = await request(app).get(`/api/children/${child._id}/routines`).set(auth(parent.token));
  assert.equal(week.status, 200);
  assert.equal(week.body.date, today);
  assert.equal(week.body.today.done, 1);
  assert.equal(week.body.items[0].todayStatus, 'completed');
});

test('check-ins are returned in the selected range and on the child overview', async () => {
  const today = todayKey(child.timezone);
  const save = await request(app).put(`/api/children/${child._id}/checkins/${today}`).set(auth(parent.token))
    .send({ sleepHours: 8, sleepQuality: 4, mood: 5, appetite: 'normal', medsTaken: true });
  assert.equal(save.status, 200);

  const list = await request(app).get(`/api/children/${child._id}/checkins?days=14`).set(auth(parent.token));
  assert.equal(list.status, 200);
  assert.equal(list.body.todayCheckin.mood, 5);
  assert.equal(list.body.summary.count, 1);

  const overview = await request(app).get(`/api/children/${child._id}/overview`).set(auth(parent.token));
  assert.equal(overview.status, 200);
  assert.equal(overview.body.today.checkin.mood, 5);
});

test('therapist search is parent-only and cannot be switched to search parents', async () => {
  await register(app, 'parent', 'Target Parent');
  const found = await request(app).get('/api/users/search?q=Target&role=parent').set(auth(parent.token));
  assert.equal(found.status, 200);
  assert.deepEqual(found.body.map((user) => user.role), ['therapist']);
  assert.equal((await request(app).get('/api/users/search?q=Target').set(auth(therapist.token))).status, 403);
});

test('therapist caseload is scoped to grants and parents can download a PDF report', async () => {
  const caseload = await request(app).get('/api/therapist/caseload').set(auth(therapist.token));
  assert.equal(caseload.status, 200);
  assert.equal(caseload.body.length, 1);
  assert.equal(caseload.body[0]._id, child._id);
  assert.equal((await request(app).get('/api/therapist/caseload').set(auth(parent.token))).status, 403);

  const report = await request(app).get(`/api/children/${child._id}/reports/progress?days=30`).set(auth(parent.token));
  assert.equal(report.status, 200);
  assert.match(report.headers['content-type'], /application\/pdf/);
  assert.match(report.headers['content-disposition'], /attachment; filename=/);
});
});
