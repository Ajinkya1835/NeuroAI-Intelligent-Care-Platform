// Children, care team, calm plan, AI consent, timeline, dashboard overview and data export.
const config = require('../config');
const { Child, User, Episode, Note, Progress, Milestone, TherapySession, Assignment, DailyCheckin } = require('../models');
const { requireRole } = require('../middleware/auth');
const { childRoute, teamOf } = require('../middleware/access');
const { z, parse, text, optionalText, stringList, dayKey: dayKeySchema, HttpError, id, createRouter } = require('../lib/http');
const { ageFrom, todayKey, addDays, dayKey } = require('../lib/dates');
const { buildProfile, visibleNotesFilter } = require('../services/profile');
const { analyze } = require('../services/insights');
const { notify } = require('../services/notify');
const { deleteChildren } = require('../services/childData');
const { childExport } = require('../services/exports');
const ai = require('../services/ai');

const router = createRouter();

const childBody = z.object({
  name: text(80, 2),
  dob: dayKeySchema,
  timezone: z.string().max(64).refine(config.isValidTimezone, 'is not a valid timezone').optional(),
  pronouns: optionalText(30),
  communication: optionalText(500),
  interests: stringList(20, 60).optional(),
  dislikes: stringList(20, 60).optional(),
  notes: optionalText(2000),
  primaryTriggers: stringList(20, 80).optional(),
  calmingStrategies: stringList(20, 80).optional()
});

const pickProvided = (data, raw) => Object.fromEntries(Object.entries(data).filter(([k]) => raw && Object.prototype.hasOwnProperty.call(raw, k)));

function summary(child, user, extra = {}) {
  const plan = child.calmPlan || {};
  return {
    _id: child._id, name: child.name, dob: child.dob, age: ageFrom(child.dob), timezone: child.timezone || config.defaultTimezone,
    pronouns: child.pronouns || '', aiEnabled: !!child.aiEnabled,
    hasCalmPlan: !!((plan.steps || []).length || (plan.helps || []).length),
    isOwner: user.role === 'parent' && String(child.parentId) === user.id,
    ...extra
  };
}

router.get('/children', async (req, res) => {
  const filter = req.user.role === 'parent' ? { parentId: req.user.id } : { grants: req.user.id };
  const kids = await Child.find(filter).sort({ name: 1 }).lean();
  const parents = req.user.role === 'therapist'
    ? Object.fromEntries((await User.find({ _id: { $in: kids.map((k) => k.parentId) } }).select('name').lean()).map((u) => [String(u._id), u.name]))
    : {};
  res.json(kids.map((k) => summary(k, req.user, req.user.role === 'therapist' ? { parentName: parents[String(k.parentId)] || '' } : {})));
});

router.post('/children', requireRole('parent'), async (req, res) => {
  const body = parse(childBody, req.body);
  const child = await Child.create({
    ...body, dob: new Date(`${body.dob}T00:00:00Z`), timezone: body.timezone || req.user.timezone, parentId: req.user.id, grants: []
  });
  res.status(201).json(summary(child.toObject(), req.user));
});

router.get('/children/:childId', childRoute(), async (req, res) => {
  const c = req.child;
  const [parent, therapists] = await Promise.all([
    User.findById(c.parentId).select('name email').lean(),
    User.find({ _id: { $in: c.grants || [] } }).select('name email').lean()
  ]);
  res.json({
    ...summary(c, req.user),
    communication: c.communication || '', interests: c.interests || [], dislikes: c.dislikes || [], notes: c.notes || '',
    primaryTriggers: c.primaryTriggers || [], calmingStrategies: c.calmingStrategies || [], calmPlan: c.calmPlan || {},
    aiAvailable: ai.available(),
    team: { parent, therapists },
    access: { isParent: req.access.isParent, isTherapist: req.access.isTherapist }
  });
});

router.get('/children/:childId/overview', childRoute(), async (req, res) => {
  const profile = await buildProfile(req.child, { days: 30, viewer: req.user });
  const tz = req.child.timezone || config.defaultTimezone;
  const today = todayKey(tz);
  const recent = await Episode.find({ childId: req.child._id, ts: { $gte: new Date(Date.now() - 15 * 86400000) } }).sort({ ts: -1 }).lean();
  const dayOf = (episode) => dayKey(episode.ts, tz);
  const last7 = recent.filter((e) => dayOf(e) >= addDays(today, -6));
  const prev7 = recent.filter((e) => dayOf(e) >= addDays(today, -13) && dayOf(e) < addDays(today, -6));
  const avgIntensity = (items) => items.length ? Math.round(items.reduce((sum, e) => sum + e.intensity, 0) / items.length * 10) / 10 : null;
  const last = recent[0] || null;
  const todayCheckin = await DailyCheckin.findOne({ childId: req.child._id, date: today }).lean();
  const scheduled = profile.routines.items.filter((r) => r.scheduledToday).map((r) => ({
    _id: r._id, title: r.title, scheduleTime: r.scheduleTime, status: r.todayStatus || 'pending', steps: r.steps || []
  }));
  const open = profile.assignments.open;
  const nowKey = today;
  const lastDaysNoEpisode = last ? Math.max(0, Math.floor((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${dayOf(last)}T12:00:00Z`)) / 86400000)) : null;
  res.json({
    child: { ...summary(req.child, req.user), interests: req.child.interests || [] },
    today: {
      date: today, routines: { total: scheduled.length, done: scheduled.filter((r) => r.status === 'completed').length, items: scheduled },
      checkin: todayCheckin
    },
    episodes: {
      last7: last7.length, prev7: prev7.length, avgIntensity7: avgIntensity(last7),
      last: last ? { _id: last._id, ts: last.ts, intensity: last.intensity, trigger: last.trigger || '' } : null,
      daysSinceLast: lastDaysNoEpisode,
      trend: last7.length >= 2 && prev7.length && avgIntensity(last7) < avgIntensity(prev7) - 0.3 ? 'improving' : last7.length >= 2 && prev7.length && avgIntensity(last7) > avgIntensity(prev7) + 0.3 ? 'worsening' : 'stable'
    },
    routines: { adherencePct: profile.routines.adherencePct, bestStreak: profile.routines.bestStreak, needsAttention: profile.routines.needsAttention },
    homework: { open: open.length, overdue: open.filter((a) => a.dueDate && a.dueDate < nowKey).length, items: open.slice(0, 4) },
    goals: profile.goalTotals,
    notes: profile.notes.slice(0, 4),
    lastSession: profile.sessions[0] || null,
    findings: analyze(profile),
    checkins: { avgSleep: profile.checkins.avgSleep, avgMood: profile.checkins.avgMood, count: profile.checkins.count },
    timezone: tz
  });
});

router.patch('/children/:childId', childRoute({ parentOnly: true }), async (req, res) => {
  const body = pickProvided(parse(childBody.partial(), req.body), req.body);
  if (body.dob) body.dob = new Date(`${body.dob}T00:00:00Z`);
  const child = await Child.findByIdAndUpdate(req.child._id, { $set: body }, { new: true, runValidators: true }).lean();
  res.json(summary(child, req.user));
});

router.delete('/children/:childId', childRoute({ parentOnly: true }), async (req, res) => {
  const { confirmName } = parse(z.object({ confirmName: z.string().trim().max(80) }), req.body);
  if (confirmName.toLowerCase() !== req.child.name.trim().toLowerCase()) throw new HttpError(400, `Type the child's name ("${req.child.name}") to confirm.`);
  await deleteChildren([req.child._id]);
  res.json({ ok: true });
});

// ---------- calm plan (parent and therapist) ----------
router.put('/children/:childId/calm-plan', childRoute(), async (req, res) => {
  const body = parse(z.object({
    warningSigns: stringList(12, 120).optional().default([]),
    helps: stringList(12, 120).optional().default([]),
    avoid: stringList(12, 120).optional().default([]),
    steps: stringList(12, 160).optional().default([]),
    safePlace: optionalText(160),
    notes: optionalText(1000)
  }), req.body);
  const calmPlan = { ...body, updatedAt: new Date(), updatedBy: req.user.name };
  await Child.updateOne({ _id: req.child._id }, { $set: { calmPlan } });
  await notify(teamOf(req.child).all.filter((u) => u !== req.user.id), { childId: req.child._id, type: 'calm-plan', title: `${req.user.name} updated ${req.child.name}'s calm plan`, link: '/child#calm-plan' });
  res.json(calmPlan);
});

// ---------- AI consent (parent only) ----------
const setAiConsent = async (req, res) => {
  const { enabled } = parse(z.object({ enabled: z.boolean() }), req.body);
  await Child.updateOne({ _id: req.child._id }, { $set: { aiEnabled: enabled } });
  res.json({ aiEnabled: enabled, aiAvailable: ai.available() });
};
router.put('/children/:childId/ai', childRoute({ parentOnly: true }), setAiConsent);
router.post('/children/:childId/ai', childRoute({ parentOnly: true }), setAiConsent);

// ---------- care team ----------
router.get('/children/:childId/team', childRoute(), async (req, res) => {
  const [parent, therapists] = await Promise.all([
    User.findById(req.child.parentId).select('name email').lean(),
    User.find({ _id: { $in: req.child.grants || [] } }).select('name email').lean()
  ]);
  res.json({ parent, therapists });
});

router.post('/children/:childId/team', childRoute({ parentOnly: true }), async (req, res) => {
  const { email } = parse(z.object({ email: z.string().trim().toLowerCase().max(160).email('must be a valid email address') }), req.body);
  const therapist = await User.findOne({ email, role: 'therapist' }).select('name email').lean();
  if (!therapist) throw new HttpError(404, 'No therapist account uses that email. Ask your therapist to sign up as a therapist first.');
  if ((req.child.grants || []).some((g) => String(g) === String(therapist._id))) throw new HttpError(409, `${therapist.name} is already on the care team.`);
  await Child.updateOne({ _id: req.child._id }, { $addToSet: { grants: therapist._id } });
  await notify([therapist._id], { childId: req.child._id, type: 'team', title: `You were added to ${req.child.name}'s care team`, body: `${req.user.name} shared ${req.child.name}'s records with you.`, link: '/caseload' });
  res.status(201).json(therapist);
});

router.delete('/children/:childId/team/:userId', childRoute(), async (req, res) => {
  const uid = id(req.params.userId, 'user id');
  const self = uid === req.user.id;
  if (!req.access.isParent && !self) throw new HttpError(403, 'Only the parent can remove other team members.');
  await Child.updateOne({ _id: req.child._id }, { $pull: { grants: uid } });
  if (!self) await notify([uid], { childId: req.child._id, type: 'team', title: `You were removed from ${req.child.name}'s care team` });
  else await notify([String(req.child.parentId)], { childId: req.child._id, type: 'team', title: `${req.user.name} left ${req.child.name}'s care team` });
  res.json({ ok: true });
});

// ---------- export ----------
router.get('/children/:childId/export', childRoute({ parentOnly: true }), async (req, res) => {
  const data = await childExport(req.child);
  const file = `neuroai-${req.child.name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}-${todayKey(req.child.timezone)}.json`;
  res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
  res.json(data);
});

// ---------- timeline ----------
router.get('/children/:childId/timeline', childRoute(), async (req, res) => {
  const { limit } = parse(z.object({ limit: z.coerce.number().int().min(1).max(300).optional().default(80) }), req.query);
  const cid = req.child._id;
  const isTherapist = req.access.isTherapist;
  const [episodes, notes, progress, milestones, sessions, assignments, checkins] = await Promise.all([
    Episode.find({ childId: cid }).sort({ ts: -1 }).limit(limit).lean(),
    Note.find({ childId: cid, ...visibleNotesFilter(req.user) }).sort({ ts: -1 }).limit(limit).lean(),
    Progress.find({ childId: cid }).sort({ ts: -1 }).limit(limit).lean(),
    Milestone.find({ childId: cid }).sort({ ts: -1 }).limit(limit).lean(),
    TherapySession.find({ childId: cid }).sort({ date: -1 }).limit(limit).lean(),
    Assignment.find({ childId: cid, status: 'done' }).sort({ completedAt: -1 }).limit(limit).lean(),
    DailyCheckin.find({ childId: cid }).sort({ date: -1 }).limit(14).lean()
  ]);
  const events = [
    ...episodes.map((e) => ({ type: 'episode', id: e._id, ts: e.ts, title: `${e.trigger || 'Episode'} (intensity ${e.intensity}/5)`, details: [e.activity, e.location].filter(Boolean).join(' - '), intensity: e.intensity })),
    ...notes.map((n) => ({ type: 'note', id: n._id, ts: n.ts, title: `${n.visibility === 'private' ? 'Private note' : 'Note'} from ${n.author}`, details: n.text, visibility: n.visibility || 'team' })),
    ...progress.map((p) => ({ type: p.source === 'worksheet' ? 'worksheet' : 'review', id: p._id, ts: p.ts, title: p.source === 'worksheet' ? 'Worksheet' : 'Goal review', details: p.obs || '', score: p.score })),
    ...milestones.map((m) => ({ type: 'milestone', id: m._id, ts: m.ts, title: m.title, details: '' })),
    ...sessions.map((s) => ({ type: 'session', id: s._id, ts: s.date, title: `Therapy session (${s.type})`, details: s.summary || '' })),
    ...assignments.map((a) => ({ type: 'assignment', id: a._id, ts: a.completedAt, title: `Completed: ${a.title}`, details: a.completionNote || '' })),
    ...checkins.map((c) => ({ type: 'checkin', id: c._id, ts: new Date(`${c.date}T12:00:00Z`), title: 'Daily check-in', details: `Sleep: ${c.sleepHours || '-'}h, Mood: ${c.mood || '-'}/5` }))
  ].sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, limit);
  res.json(events);
});

module.exports = router;
