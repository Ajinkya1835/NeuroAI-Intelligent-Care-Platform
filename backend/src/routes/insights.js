// Patterns (charts data), findings, AI summary (opt-in) and the "Ask NeuroAI" assistant.
const express = require('express');
const { Episode, AiInsight } = require('../models');
const { childRoute } = require('../middleware/access');
const { aiLimiter } = require('../middleware/rateLimits');
const { z, parse, text } = require('../lib/http');
const { DAY_MS, WEEKDAYS, dayKey, hourOf, weekdayOf, todayKey, addDays, lastDays } = require('../lib/dates');
const { avg, round1, counts } = require('../lib/stats');
const { buildProfile } = require('../services/profile');
const { analyze, ruleBasedSummary } = require('../services/insights');
const { adherenceByDay } = require('../services/routines');
const assistant = require('../services/assistant');
const ai = require('../services/ai');

const router = express.Router();
// The AI rate limit only applies when a request can actually reach the AI provider
const aiOnly = (req, res, next) => (ai.enabledFor(req.child) ? aiLimiter(req, res, next) : next());
const PARTS = ['Morning', 'Midday', 'Afternoon', 'Evening', 'Night'];
const partIndex = (h) => (h < 6 ? 4 : h < 11 ? 0 : h < 14 ? 1 : h < 17 ? 2 : h < 21 ? 3 : 4);

router.get('/children/:childId/patterns', childRoute(), async (req, res) => {
  const { days } = parse(z.object({ days: z.coerce.number().int().min(7).max(365).optional().default(30) }), req.query);
  const tz = req.child.timezone;
  const today = todayKey(tz);
  const from = addDays(today, -(days - 1));
  const prevFrom = addDays(from, -days);
  const all = await Episode.find({ childId: req.child._id, ts: { $gte: new Date(Date.now() - (days * 2 + 2) * DAY_MS) } }).sort({ ts: 1 }).lean();
  const eps = all.filter((e) => dayKey(e.ts, tz) >= from);
  const prev = all.filter((e) => { const k = dayKey(e.ts, tz); return k >= prevFrom && k < from; });

  const daily = {};
  eps.forEach((e) => { const k = dayKey(e.ts, tz); const d = (daily[k] ||= { date: k, count: 0, maxIntensity: 0 }); d.count++; d.maxIntensity = Math.max(d.maxIntensity, e.intensity); });
  const grid = Array.from({ length: 7 }, () => Array(5).fill(0));
  eps.forEach((e) => { grid[weekdayOf(e.ts, tz)][partIndex(hourOf(e.ts, tz))]++; });

  const byTrigger = counts(eps.map((e) => e.trigger)).map((t) => {
    const list = eps.filter((e) => e.trigger === t.name);
    const strat = {};
    list.forEach((e) => (e.calmingInterventions || []).forEach((s) => { if (typeof e.recoveryMinutes === 'number') (strat[s] ||= []).push(e.recoveryMinutes); }));
    const best = Object.entries(strat).map(([name, v]) => ({ name, avgRecovery: round1(avg(v)), n: v.length })).sort((a, b) => a.avgRecovery - b.avgRecovery)[0] || null;
    return { ...t, avgIntensity: round1(avg(list.map((e) => e.intensity))), avgDuration: round1(avg(list.map((e) => e.durationMinutes))), bestStrategy: best };
  });
  const strategies = (() => {
    const m = {};
    eps.forEach((e) => (e.calmingInterventions || []).forEach((s) => { const x = (m[s] ||= { used: 0, rec: [], int: [] }); x.used++; x.int.push(e.intensity); if (typeof e.recoveryMinutes === 'number') x.rec.push(e.recoveryMinutes); }));
    return Object.entries(m).map(([name, x]) => ({ name, used: x.used, avgRecovery: round1(avg(x.rec)), avgIntensity: round1(avg(x.int)) })).sort((a, b) => (a.avgRecovery ?? 999) - (b.avgRecovery ?? 999));
  })();

  // do days with most routines done line up with calmer days?
  const adherence = await adherenceByDay(req.child, days);
  const onTrack = [], slipping = [];
  Object.entries(adherence).forEach(([d, x]) => { if (!x.tracked) return; (x.completed / x.tracked >= 0.8 ? onTrack : slipping).push(daily[d]?.count || 0); });

  let calmStreak = 0, run = 0;
  lastDays(days, tz).reverse().forEach((d) => { if (daily[d]) run = 0; else calmStreak = Math.max(calmStreak, ++run); });

  res.json({
    rangeDays: days, from, to: today, timezone: tz,
    totals: {
      episodes: eps.length, previous: prev.length,
      avgIntensity: round1(avg(eps.map((e) => e.intensity))), previousAvgIntensity: round1(avg(prev.map((e) => e.intensity))),
      calmDays: days - Object.keys(daily).length, longestCalmStreak: calmStreak,
      avgDuration: round1(avg(eps.map((e) => e.durationMinutes))), avgRecovery: round1(avg(eps.map((e) => e.recoveryMinutes)))
    },
    daily: Object.values(daily),
    weekdayByPart: { weekdays: WEEKDAYS, parts: PARTS, grid },
    triggers: byTrigger,
    strategies,
    behaviors: counts(eps.flatMap((e) => e.behaviors || [])),
    locations: counts(eps.map((e) => e.location)),
    environments: counts(eps.map((e) => e.sensoryEnvironment)),
    weekdays: WEEKDAYS.map((name, i) => ({ name, count: grid[i].reduce((a, b) => a + b, 0) })),
    intensityLevels: [1, 2, 3, 4, 5].map((level) => ({ level, count: eps.filter((e) => e.intensity === level).length })),
    routineLink: {
      onTrack: { avgEpisodes: round1(avg(onTrack)), days: onTrack.length },
      slipping: { avgEpisodes: round1(avg(slipping)), days: slipping.length }
    }
  });
});

router.get('/children/:childId/insights', childRoute(), async (req, res) => {
  const { days } = parse(z.object({ days: z.coerce.number().int().min(7).max(365).optional().default(90) }), req.query);
  const p = await buildProfile(req.child, { days, viewer: req.user });
  res.json({
    dataVersion: p.dataVersion, generatedAt: p.generatedAt, rangeDays: p.rangeDays,
    findings: analyze(p),
    stats: p.episodes.stats,
    checkins: { count: p.checkins.count, avgSleep: p.checkins.avgSleep, avgMood: p.checkins.avgMood, sleepLink: p.checkins.sleepLink, series: p.checkins.series },
    weekly: p.episodes.weekly,
    ai: { available: ai.available(), enabled: !!req.child.aiEnabled }
  });
});

router.post('/children/:childId/insights/ai', childRoute(), aiOnly, async (req, res) => {
  const { refresh } = parse(z.object({ refresh: z.boolean().optional().default(false) }), req.body || {});
  const p = await buildProfile(req.child, { days: 90, viewer: req.user });
  const findings = analyze(p);
  if (!ai.enabledFor(req.child)) {
    return res.json({ ...ruleBasedSummary(p, findings), source: 'rules', aiAvailable: ai.available(), aiEnabled: !!req.child.aiEnabled, cached: false, generatedAt: new Date().toISOString() });
  }
  const hit = await AiInsight.findOne({ childId: req.child._id }).lean();
  if (hit && hit.dataVersion === p.dataVersion && !refresh) return res.json({ ...hit.result, source: hit.source, cached: true, generatedAt: hit.createdAt, aiAvailable: true, aiEnabled: true });
  let out = null, source = 'rules';
  try { out = await ai.summarize(p, findings); if (out) source = 'ai'; } catch (e) { console.warn('[insights] AI unavailable:', e.message); }
  if (!out) out = ruleBasedSummary(p, findings);
  if (source === 'ai') {
    await AiInsight.updateOne({ childId: req.child._id }, { $set: { dataVersion: p.dataVersion, source, result: out, createdAt: new Date() } }, { upsert: true });
  }
  res.json({ ...out, source, cached: false, generatedAt: new Date().toISOString(), aiAvailable: true, aiEnabled: true });
});

router.post('/children/:childId/assistant', childRoute(), aiOnly, async (req, res) => {
  const { message } = parse(z.object({ message: text(800, 1) }), req.body);
  const p = await buildProfile(req.child, { days: 90, viewer: req.user });
  res.json(await assistant.ask(p, req.child, message));
});

module.exports = router;
