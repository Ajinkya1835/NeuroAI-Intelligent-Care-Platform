// Accounts: sign-up, login, password reset, profile, sign-out-everywhere, delete account.
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const config = require('../config');
const { User } = require('../models');
const { signToken, publicUser, requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimits');
const { z, parse, text, HttpError } = require('../lib/http');
const { deleteUser } = require('../services/childData');

const COST = config.isTest ? 4 : 11;
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', COST);
const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

const email = z.string().trim().toLowerCase().max(160).email('must be a valid email address');
const password = z.string().min(8, 'must be at least 8 characters').max(200)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'must contain a letter and a number');
const timezone = z.string().max(64).refine(config.isValidTimezone, 'is not a valid timezone').optional();

const publicRouter = express.Router();
const router = express.Router();

publicRouter.post('/auth/register', authLimiter, asyncRoute(async (req, res) => {
  if (!config.allowSignup) throw new HttpError(403, 'Sign-up is closed on this server.');
  const body = parse(z.object({ name: text(80, 2), email, password, role: z.enum(['parent', 'therapist']), timezone }), req.body);
  if (await User.exists({ email: body.email })) throw new HttpError(409, 'An account with this email already exists. Try logging in.');
  const user = await User.create({
    name: body.name, email: body.email, role: body.role, timezone: body.timezone || config.defaultTimezone,
    passwordHash: await bcrypt.hash(body.password, COST), lastLoginAt: new Date()
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

publicRouter.post('/auth/login', authLimiter, asyncRoute(async (req, res) => {
  const body = parse(z.object({ email: z.string().trim().toLowerCase().min(3).max(160), password: z.string().min(1).max(200), role: z.enum(['parent', 'therapist']).optional() }), req.body);
  const user = await User.findOne({ email: body.email });
  const ok = await bcrypt.compare(body.password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Incorrect email or password.');
  if (body.role && body.role !== user.role) throw new HttpError(403, `This is a ${user.role} account. Choose "${user.role}" to log in.`);
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  res.json({ token: signToken(user), user: publicUser(user) });
}));

publicRouter.post('/auth/forgot', authLimiter, asyncRoute(async (req, res) => {
  const body = parse(z.object({ email: z.string().trim().toLowerCase().max(160) }), req.body);
  const user = await User.findOne({ email: body.email });
  let devResetUrl;
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, { $set: { resetTokenHash: sha256(token), resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000) } });
    const url = `${config.appUrl}/reset-password?token=${token}`;
    if (config.showResetLinks) {
      if (!config.isTest) console.log(`[auth] password reset link for ${user.email} (valid 30 min): ${url}`);
      devResetUrl = url;
    }
    // Production: connect an email provider here to send `url` to user.email.
  }
  res.json({ ok: true, message: 'If an account exists for that email, a reset link is on its way.', ...(devResetUrl ? { devResetUrl } : {}) });
}));

publicRouter.post('/auth/reset', authLimiter, asyncRoute(async (req, res) => {
  const body = parse(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'is invalid'), password }), req.body);
  const user = await User.findOne({ resetTokenHash: sha256(body.token), resetTokenExpires: { $gt: new Date() } }).select('+resetTokenHash +resetTokenExpires');
  if (!user) throw new HttpError(400, 'This reset link is invalid or has expired. Please request a new one.');
  user.passwordHash = await bcrypt.hash(body.password, COST);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  await user.save();
  res.json({ ok: true, token: signToken(user), user: publicUser(user) });
}));

// ---------- signed in ----------
router.get('/auth/me', requireAuth, (req, res) => res.json({ user: req.user }));

router.patch('/auth/me', requireAuth, asyncRoute(async (req, res) => {
  const body = parse(z.object({ name: text(80, 2).optional(), timezone }), req.body);
  const set = {};
  if (body.name) set.name = body.name;
  if (body.timezone) set.timezone = body.timezone;
  const user = await User.findByIdAndUpdate(req.user.id, { $set: set }, { new: true }).lean();
  res.json({ user: publicUser(user) });
}));

router.post('/auth/password', requireAuth, asyncRoute(async (req, res) => {
  const body = parse(z.object({ currentPassword: z.string().min(1).max(200), newPassword: password }), req.body);
  const user = await User.findById(req.user.id);
  if (!(await bcrypt.compare(body.currentPassword, user.passwordHash))) throw new HttpError(400, 'Your current password is not correct.');
  user.passwordHash = await bcrypt.hash(body.newPassword, COST);
  user.tokenVersion = (user.tokenVersion || 0) + 1; // signs out other devices
  await user.save();
  res.json({ ok: true, token: signToken(user), user: publicUser(user) });
}));

router.post('/auth/logout-all', requireAuth, asyncRoute(async (req, res) => {
  await User.updateOne({ _id: req.user.id }, { $inc: { tokenVersion: 1 } });
  res.json({ ok: true });
}));

router.delete('/auth/me', requireAuth, asyncRoute(async (req, res) => {
  const body = parse(z.object({ password: z.string().min(1).max(200), confirm: z.literal('DELETE') }), req.body);
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(404, 'Account not found.');
  if (!(await bcrypt.compare(body.password, user.passwordHash))) {
    throw new HttpError(400, 'Your password is not correct.');
  }
  await deleteUser(user);
  res.json({ ok: true });
}));

router.use(publicRouter);

module.exports = router;
