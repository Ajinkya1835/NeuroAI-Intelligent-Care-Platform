// Daily check-ins: last night's sleep, today's mood, appetite and medication, one per day.
const express = require('express');
const { DailyCheckin, Episode } = require('../models');
const { childRoute } = require('../middleware/access');
const { z, parse, optionalText, dayKey: dayKeySchema, HttpError } = require('../lib/http');
const { todayKey, addDays, dayKey, startOfDay } = require('../lib/dates');
const { avg, round1 } = require('../lib/stats');

const router = express.Router();

router.get('/children/:childId/checkins', childRoute(), async (req, res) => {
  const { days } = parse(z.object({ days: z.coerce.number().int().min(7).max(365).optional().default(30) }), req.query);
  const tz = req.child.timezone;
  const today = todayKey(tz);
  const from = addDays(today, -(days - 1));
  const [items, eps] = await Promise.all([
    DailyCheckin.find({ childId: req.child._id, date: { $gte: from } }).sort({ date: -1 }).lean(),
    Episode.find({ childId: req.child._id, ts: { $gte: startOfDay(from, tz) } }).select('ts intensity').lean()
  ]);
  const epByDay = {};
  eps.forEach((e) => { const k = dayKey(e.ts, tz); epByDay[k] = (epByDay[k] || 0) + 1; });
  const series = Array.from({ length: days }, (_, i) => addDays(from, i)).map((d) => {
    const c = items.find((x) => x.date === d);
    return { date: d, sleepHours: c?.sleepHours ?? null, mood: c?.mood ?? null, episodes: epByDay[d] || 0 };
  });
  res.json({
    today,
    items,
    todayCheckin: items.find((c) => c.date === today) || null,
    summary: {
      count: items.length,
      avgSleep: round1(avg(items.map((c) => c.sleepHours))),
      avgMood: round1(avg(items.map((c) => c.mood))),
      streak: (() => { let n = 0; let d = items.some((c) => c.date === today) ? today : addDays(today, -1); const set = new Set(items.map((c) => c.date)); while (set.has(d)) { n++; d = addDays(d, -1); } return n; })()
    },
    series
  });
});

router.put('/children/:childId/checkins/:date', childRoute({ parentOnly: true }), async (req, res) => {
  const date = parse(dayKeySchema, req.params.date);
  const today = todayKey(req.child.timezone);
  if (date > today) throw new HttpError(400, 'You cannot check in for a future day.');
  const body = parse(z.object({
    sleepHours: z.union([z.coerce.number().min(0).max(16), z.null()]).optional(),
    sleepQuality: z.union([z.coerce.number().int().min(1).max(5), z.null()]).optional(),
    mood: z.union([z.coerce.number().int().min(1).max(5), z.null()]).optional(),
    appetite: z.enum(['low', 'normal', 'high', '']).optional(),
    medsTaken: z.union([z.boolean(), z.null()]).optional(),
    notes: optionalText(500)
  }), req.body);
  const doc = await DailyCheckin.findOneAndUpdate(
    { childId: req.child._id, date },
    { $set: { ...body, loggedBy: req.user.id }, $setOnInsert: { childId: req.child._id, date } },
    { upsert: true, new: true, runValidators: true }
  ).lean();
  res.json(doc);
});

router.delete('/children/:childId/checkins/:date', childRoute({ parentOnly: true }), async (req, res) => {
  const date = parse(dayKeySchema, req.params.date);
  await DailyCheckin.deleteOne({ childId: req.child._id, date });
  res.json({ ok: true });
});

module.exports = router;
