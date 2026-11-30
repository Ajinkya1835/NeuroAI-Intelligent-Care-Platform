// Routines and the daily check-off log (one log row per routine per local day).
const express = require('express');
const { Routine, RoutineLog } = require('../models');
const { childRoute, loadOwned } = require('../middleware/access');
const { z, parse, text, optionalText, dayKey: dayKeySchema, HttpError } = require('../lib/http');
const { todayKey, addDays } = require('../lib/dates');
const { routineWeek } = require('../services/routines');

const router = express.Router();

const routineBody = z.object({
  title: text(120, 1),
  category: optionalText(40),
  scheduleTime: z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:MM'), z.literal("")]).optional().default(""),
  steps: z.array(z.string().trim().max(120)).max(12).optional().transform((s) => (s ? s.filter(Boolean) : s)),
  days: z.array(z.coerce.number().int().min(0).max(6)).max(7).optional().transform((d) => (d ? [...new Set(d)].sort((a, b) => a - b) : d)),
  active: z.boolean().optional(),
  supports: optionalText(200)
});

const pickProvided = (data, raw) => Object.fromEntries(Object.entries(data).filter(([k]) => raw && Object.prototype.hasOwnProperty.call(raw, k)));

router.get('/children/:childId/routines', childRoute(), async (req, res) => {
  res.json(await routineWeek(req.child));
});

router.post('/children/:childId/routines', childRoute({ parentOnly: true }), async (req, res) => {
  const body = parse(routineBody, req.body);
  if (body.days && !body.days.length) throw new HttpError(400, 'Pick at least one day.');
  res.status(201).json(await Routine.create({ ...body, childId: req.child._id }));
});

router.patch('/routines/:id', async (req, res) => {
  const r = await loadOwned(req, Routine, req.params.id, { parentOnly: true, notFound: 'Routine not found.' });
  const body = pickProvided(parse(routineBody.partial(), req.body), req.body);
  if (body.days && !body.days.length) throw new HttpError(400, 'Pick at least one day.');
  res.json(await Routine.findByIdAndUpdate(r._id, { $set: body }, { new: true, runValidators: true }).lean());
});

router.delete('/routines/:id', async (req, res) => {
  const r = await loadOwned(req, Routine, req.params.id, { parentOnly: true, notFound: 'Routine not found.' });
  await RoutineLog.deleteMany({ routineId: r._id });
  await Routine.deleteOne({ _id: r._id });
  res.json({ ok: true });
});

router.put('/routines/:id/log', async (req, res) => {
  const r = await loadOwned(req, Routine, req.params.id, { parentOnly: true, notFound: 'Routine not found.' });
  const body = parse(z.object({ status: z.enum(['completed', 'skipped', 'pending']), date: dayKeySchema.optional() }), req.body);
  const today = todayKey(req.child.timezone);
  const date = body.date || today;
  if (date > today) throw new HttpError(400, 'You cannot log a day that has not happened yet.');
  if (date < addDays(today, -30)) throw new HttpError(400, 'Only the last 30 days can be changed.');
  if (body.status === 'pending') await RoutineLog.deleteOne({ routineId: r._id, date });
  else await RoutineLog.updateOne({ routineId: r._id, date }, { $set: { status: body.status, childId: r.childId, updatedBy: req.user.id } }, { upsert: true });
  res.json({ ok: true, date, status: body.status });
});

module.exports = router;
