// Episodes: logging, viewing, editing, and deleting meltdowns/shutdowns.
const express = require('express');
const { Episode } = require('../models');
const { childRoute, loadOwned } = require('../middleware/access');
const { z, parse, text, optionalText, stringList, dayKey: dayKeySchema, HttpError } = require('../lib/http');
const { addDays, startOfDay, endOfDay, todayKey } = require('../lib/dates');
const { avg, round1, counts } = require('../lib/stats');
const { notifyTeam } = require('../services/notify');
const { episodesCsv } = require('../services/exports');

const router = express.Router();

const episodeBody = z.object({
  ts: z.coerce.date().optional(),
  intensity: z.coerce.number().int().min(1).max(5),
  trigger: optionalText(80),
  activity: optionalText(500),
  location: optionalText(200),
  response: optionalText(500),
  durationMinutes: z.coerce.number().int().min(0).max(1440).nullable().optional(),
  recoveryMinutes: z.coerce.number().int().min(0).max(1440).nullable().optional(),
  behaviors: stringList(20, 100).optional(),
  calmingInterventions: stringList(20, 100).optional(),
  postEpisodeBehavior: optionalText(500),
  sensoryEnvironment: optionalText(500),
  sleepHours: z.coerce.number().min(0).max(24).nullable().optional(),
  hungerLevel: optionalText(80),
  notes: optionalText(2000)
});

const pickProvided = (data, raw) => Object.fromEntries(Object.entries(data).filter(([k]) => raw && Object.prototype.hasOwnProperty.call(raw, k)));

function checkInTime(ts) {
  if (ts && ts.getTime() > Date.now() + 10 * 60 * 1000) throw new HttpError(400, 'An episode cannot be in the future.');
}
router.get('/children/:childId/episodes', childRoute(), async (req, res) => {
  const q = parse(z.object({
    q: z.string().trim().max(60).optional(),
    trigger: z.string().trim().max(80).optional(),
    min: z.coerce.number().int().min(1).max(5).optional(),
    max: z.coerce.number().int().min(1).max(5).optional(),
    from: dayKeySchema.optional(),
    to: dayKeySchema.optional(),
    limit: z.coerce.number().int().min(1).max(500).optional().default(200)
  }), req.query);
  const tz = req.child.timezone;
  const filter = { childId: req.child._id };
  if (q.min || q.max) filter.intensity = { ...(q.min ? { $gte: q.min } : {}), ...(q.max ? { $lte: q.max } : {}) };
  if (q.trigger) filter.trigger = q.trigger;
  if (q.from || q.to) filter.ts = { ...(q.from ? { $gte: startOfDay(q.from, tz) } : {}), ...(q.to ? { $lte: endOfDay(q.to, tz) } : {}) };
  let items = await Episode.find(filter).sort({ ts: -1 }).limit(q.limit).lean();
  if (q.q) {
    const needle = q.q.toLowerCase();
    items = items.filter((e) => [e.trigger, e.activity, e.location, e.response, e.notes, e.postEpisodeBehavior, ...(e.behaviors || []), ...(e.calmingInterventions || [])].join(' ').toLowerCase().includes(needle));
  }
  const triggers = counts((await Episode.find({ childId: req.child._id }).select('trigger').lean()).map((e) => e.trigger)).map((t) => t.name);
  res.json({
    items,
    triggers,
    summary: {
      count: items.length,
      avgIntensity: round1(avg(items.map((e) => e.intensity))),
      avgDuration: round1(avg(items.map((e) => e.durationMinutes))),
      avgRecovery: round1(avg(items.map((e) => e.recoveryMinutes)))
    }
  });
});

router.post('/children/:childId/episodes', childRoute(), async (req, res) => {
  const body = parse(episodeBody, req.body);
  checkInTime(body.ts);
  const episode = await Episode.create({ ...body, childId: req.child._id, ts: body.ts || new Date(), loggedBy: req.user.id, loggedByName: req.user.name });
  if (req.access.isParent && episode.intensity >= 4) {
    await notifyTeam(req, req.child, { type: 'episode', title: `Intensity ${episode.intensity} episode for ${req.child.name}`, body: `Trigger: ${episode.trigger}`, link: '/episodes' }, { only: 'therapists' });
  } else if (req.access.isTherapist) {
    await notifyTeam(req, req.child, { type: 'episode', title: `${req.user.name} logged an episode for ${req.child.name}`, link: '/episodes' }, { only: 'parent' });
  }
  res.status(201).json(episode);
});

async function editable(req) {
  const ep = await loadOwned(req, Episode, req.params.id, { notFound: 'Episode not found.' });
  if (!req.access.isParent && String(ep.loggedBy) !== req.user.id) throw new HttpError(403, 'You can only change episodes you logged.');
  return ep;
}

router.patch('/episodes/:id', async (req, res) => {
  const ep = await editable(req);
  const body = pickProvided(parse(episodeBody.partial(), req.body), req.body);
  checkInTime(body.ts);
  const updated = await Episode.findByIdAndUpdate(ep._id, { $set: body }, { new: true, runValidators: true }).lean();
  res.json(updated);
});

router.delete('/episodes/:id', async (req, res) => {
  const ep = await editable(req);
  await Episode.deleteOne({ _id: ep._id });
  res.json({ ok: true });
});

router.get('/children/:childId/episodes.csv', childRoute(), async (req, res) => {
  const tz = req.child.timezone;
  const q = parse(z.object({ from: dayKeySchema.optional(), to: dayKeySchema.optional() }), req.query);
  const from = q.from || addDays(todayKey(tz), -365);
  const to = q.to || todayKey(tz);
  const items = await Episode.find({ childId: req.child._id, ts: { $gte: startOfDay(from, tz), $lte: endOfDay(to, tz) } }).sort({ ts: 1 }).lean();
  const name = req.child.name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="episodes-${name}-${from}-to-${to}.csv"`);
  res.send(episodesCsv(items, tz));
});

module.exports = router;
