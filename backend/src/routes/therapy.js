// Therapist workflow: goals + reviews, milestones, therapy sessions and home practice.
const express = require('express');
const { Goal, Progress, Milestone, TherapySession, Assignment, Activity } = require('../models');
const { childRoute, loadOwned } = require('../middleware/access');
const { z, parse, text, optionalText, objectId, dayKey: dayKeySchema, HttpError } = require('../lib/http');
const { goalsFor, goalProgress } = require('../services/goals');
const { notifyTeam } = require('../services/notify');
const { TEACHING_BY_SLUG, findWorksheet } = require('../services/content');
const { zonedTime, dayKey } = require('../lib/dates');

const router = express.Router();
const pickProvided = (data, raw) => Object.fromEntries(Object.entries(data).filter(([k]) => raw && Object.prototype.hasOwnProperty.call(raw, k)));

// ---------- goals ----------
const goalBody = z.object({
  area: text(80, 1),
  title: text(160, 3),
  description: optionalText(1000),
  targetScore: z.coerce.number().int().min(1).max(100),
  status: z.enum(['active', 'archived']).optional()
});

router.get('/children/:childId/goals', childRoute(), async (req, res) => {
  res.json(await goalsFor(req.child._id));
});

router.post('/children/:childId/goals', childRoute({ therapistOnly: true }), async (req, res) => {
  const body = parse(goalBody, req.body);
  const goal = await Goal.create({ ...body, childId: req.child._id, createdBy: req.user.id });
  await notifyTeam(req, req.child, { type: 'goal', title: `New goal for ${req.child.name}: ${goal.title}`, link: '/goals' }, { only: 'parent' });
  res.status(201).json(goalProgress(goal.toObject(), []));
});

router.patch('/goals/:id', async (req, res) => {
  const goal = await loadOwned(req, Goal, req.params.id, { therapistOnly: true, notFound: 'Goal not found.' });
  const body = pickProvided(parse(goalBody.partial(), req.body), req.body);
  const updated = await Goal.findByIdAndUpdate(goal._id, { $set: body }, { new: true }).lean();
  res.json(goalProgress(updated, await Progress.find({ childId: goal.childId }).lean()));
});

router.delete('/goals/:id', async (req, res) => {
  const goal = await loadOwned(req, Goal, req.params.id, { therapistOnly: true, notFound: 'Goal not found.' });
  await Progress.deleteMany({ goalId: goal._id, source: { $ne: 'worksheet' } });
  await Goal.deleteOne({ _id: goal._id });
  res.json({ ok: true });
});

router.post('/goals/:id/reviews', async (req, res) => {
  const goal = await loadOwned(req, Goal, req.params.id, { therapistOnly: true, notFound: 'Goal not found.' });
  const body = parse(z.object({ score: z.coerce.number().min(0).max(100), obs: optionalText(500) }), req.body);
  const before = goalProgress(goal, await Progress.find({ childId: goal.childId }).lean());
  await Progress.create({ childId: goal.childId, goalId: goal._id, area: goal.area, score: body.score, obs: body.obs || 'Therapist review', source: 'therapist', authorId: req.user.id });
  const after = goalProgress(goal, await Progress.find({ childId: goal.childId }).lean());
  if (after.status === 'achieved' && before.status !== 'achieved') {
    await Milestone.create({ childId: goal.childId, title: `Goal reached: ${goal.title}`, createdBy: req.user.id });
    await notifyTeam(req, req.child, { type: 'milestone', title: `${req.child.name} reached a goal: ${goal.title}`, link: '/goals' });
  } else {
    await notifyTeam(req, req.child, { type: 'goal', title: `Progress review for ${req.child.name}: ${goal.title}`, body: `${body.score}/${goal.targetScore}`, link: '/goals' }, { only: 'parent' });
  }
  res.status(201).json(after);
});

// ---------- milestones (parents and therapists can celebrate them) ----------
router.get('/children/:childId/milestones', childRoute(), async (req, res) => {
  res.json(await Milestone.find({ childId: req.child._id }).sort({ ts: -1 }).lean());
});

router.post('/children/:childId/milestones', childRoute(), async (req, res) => {
  const body = parse(z.object({ title: text(160, 2), date: dayKeySchema.optional() }), req.body);
  const ts = body.date ? zonedTime(body.date, '12:00', req.child.timezone) : new Date();
  const m = await Milestone.create({ childId: req.child._id, title: body.title, ts, createdBy: req.user.id });
  await notifyTeam(req, req.child, { type: 'milestone', title: `New milestone for ${req.child.name}: ${m.title}`, link: '/goals' });
  res.status(201).json(m);
});

router.delete('/milestones/:id', async (req, res) => {
  const m = await loadOwned(req, Milestone, req.params.id, { notFound: 'Milestone not found.' });
  if (m.createdBy && String(m.createdBy) !== req.user.id && !req.access.isParent) throw new HttpError(403, 'You can only remove milestones you added.');
  await Milestone.deleteOne({ _id: m._id });
  res.json({ ok: true });
});

// ---------- therapy sessions ----------
const sessionBody = z.object({
  date: dayKeySchema,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().default('10:00'),
  durationMinutes: z.union([z.coerce.number().int().min(0).max(600), z.null()]).optional(),
  type: z.enum(['clinic', 'online', 'home', 'school']).optional().default('clinic'),
  goalIds: z.array(objectId).max(20).optional().default([]),
  summary: optionalText(4000),
  homePractice: optionalText(2000),
  privateNotes: optionalText(4000),
  createHomework: z.boolean().optional().default(false),
  homeworkDue: dayKeySchema.optional()
});

const forViewer = (s, isTherapist) => (isTherapist ? s : { ...s, privateNotes: undefined });

router.get('/children/:childId/sessions', childRoute(), async (req, res) => {
  const list = await TherapySession.find({ childId: req.child._id }).sort({ date: -1 }).limit(100).lean();
  res.json(list.map((s) => forViewer(s, req.access.isTherapist)));
});

router.post('/children/:childId/sessions', childRoute({ therapistOnly: true }), async (req, res) => {
  const body = parse(sessionBody, req.body);
  const goals = await Goal.find({ childId: req.child._id, _id: { $in: body.goalIds } }).select('_id').lean();
  const session = await TherapySession.create({
    childId: req.child._id, therapistId: req.user.id, therapistName: req.user.name,
    date: zonedTime(body.date, body.time, req.child.timezone), durationMinutes: body.durationMinutes ?? null, type: body.type,
    goalIds: goals.map((g) => g._id), summary: body.summary, homePractice: body.homePractice, privateNotes: body.privateNotes
  });
  if (body.createHomework && body.homePractice) {
    await Assignment.create({
      childId: req.child._id, createdBy: req.user.id, createdByName: req.user.name, kind: 'custom',
      title: body.homePractice.split('\n')[0].slice(0, 160), details: body.homePractice, dueDate: body.homeworkDue
    });
  }
  await notifyTeam(req, req.child, { type: 'session', title: `Session notes for ${req.child.name} from ${req.user.name}`, body: body.summary.slice(0, 140), link: '/sessions' }, { only: 'parent' });
  res.status(201).json(session);
});

router.patch('/sessions/:id', async (req, res) => {
  const s = await loadOwned(req, TherapySession, req.params.id, { therapistOnly: true, notFound: 'Session not found.' });
  if (String(s.therapistId) !== req.user.id) throw new HttpError(403, 'Only the therapist who wrote this session can change it.');
  const raw = parse(sessionBody.partial(), req.body);
  const body = pickProvided(raw, req.body);
  delete body.createHomework; delete body.homeworkDue;
  if (body.date || body.time) {
    const tz = req.child.timezone;
    const keepTime = new Date(s.date).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    body.date = zonedTime(body.date || dayKey(s.date, tz), body.time || keepTime, tz);
    delete body.time;
  }
  if (body.goalIds) {
    // like POST: only goals that belong to this child
    body.goalIds = (await Goal.find({ childId: s.childId, _id: { $in: body.goalIds } }).select('_id').lean()).map((g) => g._id);
  }
  res.json(await TherapySession.findByIdAndUpdate(s._id, { $set: body }, { new: true }).lean());
});

router.delete('/sessions/:id', async (req, res) => {
  const s = await loadOwned(req, TherapySession, req.params.id, { therapistOnly: true, notFound: 'Session not found.' });
  if (String(s.therapistId) !== req.user.id) throw new HttpError(403, 'Only the therapist who wrote this session can delete it.');
  await TherapySession.deleteOne({ _id: s._id });
  res.json({ ok: true });
});

// ---------- home practice (assignments) ----------
const assignmentBody = z.object({
  title: text(160, 2),
  details: optionalText(2000),
  kind: z.enum(['custom', 'worksheet', 'activity']).optional().default('custom'),
  moduleSlug: z.string().trim().max(80).optional(),
  worksheetId: z.string().trim().max(80).optional(),
  activityId: objectId.optional(),
  dueDate: dayKeySchema.optional()
});

async function checkRefs(body) {
  if (body.kind === 'worksheet') {
    const mod = TEACHING_BY_SLUG.get(body.moduleSlug);
    if (!findWorksheet(mod, body.worksheetId)) throw new HttpError(400, 'That worksheet does not exist.');
  }
  if (body.kind === 'activity' && !(body.activityId && (await Activity.exists({ _id: body.activityId })))) throw new HttpError(400, 'That activity does not exist.');
}

router.get('/children/:childId/assignments', childRoute(), async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['open', 'done', 'all']).optional().default('all') }), req.query);
  const filter = { childId: req.child._id, ...(status === 'all' ? {} : { status }) };
  res.json(await Assignment.find(filter).sort({ status: -1, dueDate: 1, createdAt: -1 }).limit(200).lean());
});

router.post('/children/:childId/assignments', childRoute({ therapistOnly: true }), async (req, res) => {
  const body = parse(assignmentBody, req.body);
  await checkRefs(body);
  const a = await Assignment.create({ ...body, childId: req.child._id, createdBy: req.user.id, createdByName: req.user.name });
  await notifyTeam(req, req.child, { type: 'homework', title: `New home practice for ${req.child.name}: ${a.title}`, body: a.dueDate ? `Due ${a.dueDate}` : '', link: '/homework' }, { only: 'parent' });
  res.status(201).json(a);
});

router.patch('/assignments/:id', async (req, res) => {
  const a = await loadOwned(req, Assignment, req.params.id, { therapistOnly: true, notFound: 'Task not found.' });
  const body = pickProvided(parse(assignmentBody.partial(), req.body), req.body);
  await checkRefs({ ...a, ...body });
  res.json(await Assignment.findByIdAndUpdate(a._id, { $set: body }, { new: true }).lean());
});

router.post('/assignments/:id/complete', async (req, res) => {
  const a = await loadOwned(req, Assignment, req.params.id, { parentOnly: true, notFound: 'Task not found.' });
  const { note } = parse(z.object({ note: optionalText(1000) }), req.body || {});
  const updated = await Assignment.findByIdAndUpdate(a._id, { $set: { status: 'done', completedAt: new Date(), completedBy: req.user.id, completionNote: note } }, { new: true }).lean();
  await notifyTeam(req, req.child, { type: 'homework', title: `${req.child.name} finished home practice: ${a.title}`, body: note.slice(0, 140), link: '/homework' }, { only: 'therapists' });
  res.json(updated);
});

router.post('/assignments/:id/reopen', async (req, res) => {
  const a = await loadOwned(req, Assignment, req.params.id, { notFound: 'Task not found.' });
  res.json(await Assignment.findByIdAndUpdate(a._id, { $set: { status: 'open' }, $unset: { completedAt: 1, completedBy: 1 } }, { new: true }).lean());
});

router.delete('/assignments/:id', async (req, res) => {
  const a = await loadOwned(req, Assignment, req.params.id, { therapistOnly: true, notFound: 'Task not found.' });
  await Assignment.deleteOne({ _id: a._id });
  res.json({ ok: true });
});

module.exports = router;
