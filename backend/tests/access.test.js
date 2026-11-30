const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, reset, auth, register, addChild, grant, request } = require('./helpers');

let app, parentA, parentB, therapist, outsider, childA;
before(async () => { app = await start(); });
beforeEach(async () => {
  await reset();
  parentA = await register(app, 'parent', 'Parent A');
  parentB = await register(app, 'parent', 'Parent B');
  therapist = await register(app, 'therapist', 'Therapist');
  outsider = await register(app, 'therapist', 'Outsider');
  childA = await addChild(app, parentA, { name: 'Child A' });
  await grant(app, parentA, childA._id, therapist);
});
after(stop);

test('a parent can only access children in their own family', async () => {
  const childB = await addChild(app, parentB, { name: 'Child B' });
  assert.equal((await request(app).get(`/api/children/${childA._id}`).set(auth(parentA.token))).status, 200);
  assert.equal((await request(app).get(`/api/children/${childB._id}`).set(auth(parentA.token))).status, 404);
  assert.equal((await request(app).get('/api/children').set(auth(parentA.token))).body.length, 1);
});

test('a therapist can access only children who granted access', async () => {
  assert.equal((await request(app).get(`/api/children/${childA._id}`).set(auth(therapist.token))).status, 200);
  assert.equal((await request(app).get(`/api/children/${childA._id}`).set(auth(outsider.token))).status, 404);
  assert.equal((await request(app).get('/api/children').set(auth(outsider.token))).body.length, 0);
});

test('private notes are limited to the care team therapists', async () => {
  const privateNote = await request(app).post(`/api/children/${childA._id}/notes`).set(auth(therapist.token)).send({ text: 'Clinical note', visibility: 'private' });
  assert.equal(privateNote.status, 201);
  assert.equal((await request(app).get(`/api/children/${childA._id}/notes`).set(auth(parentA.token))).body.length, 0);
  assert.equal((await request(app).get(`/api/children/${childA._id}/notes?visibility=private`).set(auth(therapist.token))).body.length, 1);
  assert.equal((await request(app).get(`/api/children/${childA._id}/notes`).set(auth(outsider.token))).status, 404);
});

test('learning progress always belongs to the caller', async () => {
  const res = await request(app).get(`/api/learning/overview?parentId=${parentA.user.id}`).set(auth(parentB.token));
  assert.equal(res.status, 200);
  assert.ok(res.body.modules.every((m) => m.status === 'not_started'), 'parentId in the query is ignored');
  assert.equal((await request(app).get('/api/learning/overview').set(auth(therapist.token))).status, 403);
});

test('role rules: parent-only and therapist-only actions', async () => {
  assert.equal((await request(app).post(`/api/children/${childA._id}/routines`).set(auth(therapist.token)).send({ title: 'x' })).status, 403);
  assert.equal((await request(app).post(`/api/children/${childA._id}/goals`).set(auth(parentA.token)).send({ area: 'A', title: 'Goal one', targetScore: 80 })).status, 403);
  assert.equal((await request(app).post(`/api/children/${childA._id}/notes`).set(auth(parentA.token)).send({ text: 'secret', visibility: 'private' })).status, 403);
  assert.equal((await request(app).put(`/api/children/${childA._id}/ai`).set(auth(therapist.token)).send({ enabled: true })).status, 403);
  assert.equal((await request(app).delete(`/api/children/${childA._id}`).set(auth(therapist.token)).send({ confirmName: 'Child A' })).status, 403);
});

test('parent can revoke a therapist, therapist can leave', async () => {
  const kid = await addChild(app, parentA, { name: 'Second' });
  await grant(app, parentA, kid._id, outsider);
  assert.equal((await request(app).get(`/api/children/${kid._id}`).set(auth(outsider.token))).status, 200);
  assert.equal((await request(app).delete(`/api/children/${kid._id}/team/${outsider.user.id}`).set(auth(parentA.token))).status, 200);
  assert.equal((await request(app).get(`/api/children/${kid._id}`).set(auth(outsider.token))).status, 404);
  await grant(app, parentA, kid._id, outsider);
  assert.equal((await request(app).delete(`/api/children/${kid._id}/team/${outsider.user.id}`).set(auth(outsider.token))).status, 200);
  assert.equal((await request(app).post(`/api/children/${kid._id}/team`).set(auth(parentA.token)).send({ email: parentB.email })).status, 404, 'only therapist accounts can be added');
});

test('deleting a child needs the exact name and removes its data', async () => {
  const kid = await addChild(app, parentA, { name: 'Temp Kid' });
  await request(app).post(`/api/children/${kid._id}/episodes`).set(auth(parentA.token)).send({ intensity: 2 });
  assert.equal((await request(app).delete(`/api/children/${kid._id}`).set(auth(parentA.token)).send({ confirmName: 'wrong' })).status, 400);
  assert.equal((await request(app).delete(`/api/children/${kid._id}`).set(auth(parentA.token)).send({ confirmName: 'temp kid' })).status, 200);
  assert.equal((await request(app).get(`/api/children/${kid._id}`).set(auth(parentA.token))).status, 404);
});
