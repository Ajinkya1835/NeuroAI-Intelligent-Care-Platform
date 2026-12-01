// Miscellaneous routes: notifications, user search, and global utilities.
const { Notification, User, AiInsight, Child } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { childRoute } = require('../middleware/access');
const { z, parse, text, HttpError, objectId, createRouter } = require('../lib/http');
const { buildProfile } = require('../services/profile');
const { analyze } = require('../services/insights');
const { buildReportPdf } = require('../services/pdf/report');
const { todayKey, addDays } = require('../lib/dates');

const router = createRouter();

// ---------- notifications ----------
router.get('/notifications', requireAuth, async (req, res) => {
  const { limit } = parse(z.object({ limit: z.coerce.number().int().min(1).max(100).optional().default(50) }), req.query);
  
  const notifications = await Notification.find({ userId: req.user.id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
    
  const unreadCount = await Notification.countDocuments({ userId: req.user.id, read: false });
  
  res.json({ notifications, unreadCount });
});

router.post('/notifications/read', requireAuth, async (req, res) => {
  const { ids } = parse(z.object({ ids: z.array(objectId).max(100).optional() }), req.body);
  
  const filter = { userId: req.user.id };
  if (ids && ids.length) filter._id = { $in: ids };
  
  await Notification.updateMany(filter, { $set: { read: true } });
  res.json({ ok: true });
});

router.delete('/notifications', requireAuth, async (req, res) => {
  await Notification.deleteMany({ userId: req.user.id, read: true });
  res.json({ ok: true });
});

// ---------- user directory ----------
// Used by parents to search for a therapist to invite to their care team
router.get('/users/search', requireAuth, async (req, res) => {
  const { q } = parse(z.object({
    q: text(100, 2)
  }), req.query);

  if (req.user.role !== 'parent') throw new HttpError(403, 'Only parents can search for therapists.');

  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const users = await User.find({
    role: 'therapist',
    _id: { $ne: req.user.id }, // don't return yourself
    $or: [
      { name: { $regex: esc, $options: 'i' } },
      { email: { $regex: esc, $options: 'i' } }
    ]
  })
  .select('name email role')
  .limit(10)
  .lean();

  res.json(users);
});

router.get('/therapist/caseload', async (req, res) => {
  if (req.user.role !== 'therapist') throw new HttpError(403, 'Only therapists can view a caseload.');
  const children = await Child.find({ grants: req.user.id }).sort({ name: 1 }).limit(100).lean();
  const rows = await Promise.all(children.map(async (child) => {
    const p = await buildProfile(child, { days: 7, viewer: req.user });
    const flags = analyze(p).filter((finding) => finding.kind === 'watch')
      .map((finding) => ({ level: 'high', text: finding.title }));
    const goals = p.goals.filter((goal) => goal.status !== 'archived');
    const lastReview = goals.map((goal) => goal.lastReviewAt).filter(Boolean)
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;
    const episodes7d = p.episodes.stats.total;
    return {
      _id: String(child._id), name: child.name, age: p.age, parent: p.team.parent?.name || null,
      episodes7d, avgIntensity7d: p.episodes.stats.avgIntensity, trend: p.episodes.stats.trend,
      adherencePct: p.routines.adherencePct,
      goalsReached: goals.filter((goal) => goal.status === 'achieved').length, goalsTotal: goals.length,
      openHomework: p.assignments.open.length, lastReview, lastSession: p.sessions[0]?.date || null,
      flags, priority: flags.length * 100 + episodes7d
    };
  }));
  rows.sort((a, b) => b.priority - a.priority || b.episodes7d - a.episodes7d);
  res.json(rows);
});

router.get('/children/:childId/reports/progress', childRoute(), async (req, res, next) => {
  const { days } = parse(z.object({ days: z.coerce.number().int().min(7).max(365).optional().default(30) }), req.query);
  const profile = await buildProfile(req.child, { days, viewer: req.user });
  const to = todayKey(req.child.timezone);
  const from = addDays(to, -(days - 1));
  const filename = `neuroai-progress-${String(req.child._id)}-${days}-days.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  const pdf = buildReportPdf(profile, { from, to, preparedFor: req.user.name });
  pdf.on('error', next);
  pdf.pipe(res);
  pdf.end();
});

// ---------- AI data management ----------
// Allows a parent to wipe the cached AI insights for a child if they change their mind
router.delete('/children/:childId/ai-cache', childRoute({ parentOnly: true }), async (req, res) => {
  await AiInsight.deleteOne({ childId: req.child._id });
  res.json({ ok: true });
});

module.exports = router;
