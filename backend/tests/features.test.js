const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, auth, register, request } = require('./helpers');

let app;
before(async () => { app = await start(); });
after(stop);

test('register, login and /me', async () => {
  const p = await register(app, 'parent', 'Asha Parent');
  assert.equal(p.user.role, 'parent');
  const login = await request(app).post('/api/auth/login').send({ email: p.email.toUpperCase(), password: p.password });
  assert.equal(login.status, 200);
  const me = await request(app).get('/api/auth/me').set(auth(login.body.token));
  assert.equal(me.body.user.name, 'Asha Parent');
  assert.equal(me.body.user.timezone, 'Asia/Kolkata');
});

test('rejects bad credentials, weak passwords and duplicate emails', async () => {
  const p = await register(app, 'parent');
  assert.equal((await request(app).post('/api/auth/login').send({ email: p.email, password: 'wrong-pass1' })).status, 401);
  assert.equal((await request(app).post('/api/auth/login').send({ email: 'nobody@test.example', password: 'whatever1' })).status, 401);
  const weak = await request(app).post('/api/auth/register').send({ name: 'Weak', email: 'weak@test.example', password: 'short', role: 'parent' });
  assert.equal(weak.status, 400);
  const dup = await request(app).post('/api/auth/register').send({ name: 'Dup', email: p.email, password: 'Passw0rd1', role: 'parent' });
  assert.equal(dup.status, 409);
});

test('unauthenticated and forged requests are refused', async () => {
  assert.equal((await request(app).get('/api/children')).status, 401);
  assert.equal((await request(app).get('/api/children').set({ Authorization: 'Bearer not-a-token' })).status, 401);
  // v1 accepted ?token= on GET requests; v2 never reads tokens from the URL
  const p = await register(app, 'parent');
  assert.equal((await request(app).get(`/api/children?token=${p.token}`)).status, 401);
});

test('changing the password signs out old sessions', async () => {
  const p = await register(app, 'parent');
  const change = await request(app).post('/api/auth/password').set(auth(p.token)).send({ currentPassword: p.password, newPassword: 'NewPassw0rd' });
  assert.equal(change.status, 200);
  assert.equal((await request(app).get('/api/auth/me').set(auth(p.token))).status, 401, 'old token revoked');
  assert.equal((await request(app).get('/api/auth/me').set(auth(change.body.token))).status, 200, 'new token works');
});

test('sign out everywhere revokes tokens', async () => {
  const p = await register(app, 'therapist');
  assert.equal((await request(app).post('/api/auth/logout-all').set(auth(p.token))).status, 200);
  assert.equal((await request(app).get('/api/auth/me').set(auth(p.token))).status, 401);
});

test('password reset flow (dev link) works once', async () => {
  const p = await register(app, 'parent');
  const forgot = await request(app).post('/api/auth/forgot').send({ email: p.email });
  assert.equal(forgot.status, 200);
  const token = new URL(forgot.body.devResetUrl).searchParams.get('token');
  const reset = await request(app).post('/api/auth/reset').send({ token, password: 'Reset1234' });
  assert.equal(reset.status, 200);
  assert.equal((await request(app).post('/api/auth/reset').send({ token, password: 'Again1234' })).status, 400, 'token is single-use');
  assert.equal((await request(app).post('/api/auth/login').send({ email: p.email, password: 'Reset1234' })).status, 200);
  const unknown = await request(app).post('/api/auth/forgot').send({ email: 'ghost@test.example' });
  assert.equal(unknown.status, 200, 'same answer for unknown emails');
});

test('profile update and account deletion', async () => {
  const p = await register(app, 'parent');
  const upd = await request(app).patch('/api/auth/me').set(auth(p.token)).send({ name: 'Renamed', timezone: 'Europe/London' });
  assert.equal(upd.body.user.timezone, 'Europe/London');
  assert.equal((await request(app).patch('/api/auth/me').set(auth(p.token)).send({ timezone: 'Mars/Base' })).status, 400);
  await request(app).post('/api/children').set(auth(p.token)).send({ name: 'Kid', dob: '2019-02-02' });
  assert.equal((await request(app).delete('/api/auth/me').set(auth(p.token)).send({ password: p.password, confirm: 'DELETE' })).status, 200);
  assert.equal((await request(app).post('/api/auth/login').send({ email: p.email, password: p.password })).status, 401);
});
