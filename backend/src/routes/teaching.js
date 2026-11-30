// "Teach": printable home worksheets. Each task is marked 2 = on their own, 1 = with help,
// 0 = not yet. 80%+ on a worksheet = mastered (creates a milestone the first time).
const express = require('express');
const multer = require('multer');
const config = require('../config');
const { Progress, Milestone, TeachingSubmission } = require('../models');
const { childRoute, loadOwned } = require('../middleware/access');
const { z, parse, optionalText, dayKey: dayKeySchema, HttpError } = require('../lib/http');
const { ageFrom, todayKey, addDays, dayKey } = require('../lib/dates');
const { avg, round0 } = require('../lib/stats');
const { TEACHING, TEACHING_BY_SLUG, worksheetsOf, findWorksheet, publicTeachingModule } = require('../services/content');
const { buildWorksheetPdf, latin } = require('../services/pdf/worksheet');
const { saveUpload, deleteUpload, uploads } = require('../db');
const { notifyTeam } = require('../services/notify');
const { mongoose } = require('../db');

const router = express.Router();
const MASTERY = 80;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.uploads.maxBytes, files: 1, fields: 20 },
  fileFilter: (_req, file, cb) => (config.uploads.mimes.includes(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Upload a photo (JPG, PNG, WebP) or a PDF.')))
});

// Light check that the bytes match the declared type (the browser's mimetype can be spoofed).
function looksLike(mime, buf) {
  if (!buf || buf.length < 12) return false;
  if (mime === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8;
  if (mime === 'image/png') return buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === 'image/webp') return buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP';
  if (mime === 'application/pdf') return buf.slice(0, 5).toString('latin1') === '%PDF-';
  return false;
}

function statsFor(subs) {
  const out = {};
  [...subs].sort((a, b) => new Date(a.ts) - new Date(b.ts)).forEach((s) => {
    const key = `${s.moduleSlug}/${s.worksheetId}`;
    const x = out[key] || { attempts: 0, best: 0, last: 0, lastAt: null, status: 'practising' };
    x.attempts++; x.best = Math.max(x.best, s.percent); x.last = s.percent; x.lastAt = s.ts;
    x.status = x.best >= MASTERY ? 'mastered' : 'practising';
    out[key] = x;
  });
  return out;
}

function moduleProgress(m, stats) {
  const sheets = worksheetsOf(m);
  const results = {};
  sheets.forEach((w) => { const r = stats[`${m.slug}/${w.id}`]; if (r) results[w.id] = r; });
  const done = Object.keys(results).length;
  const mastered = Object.values(results).filter((r) => r.status === 'mastered').length;
  const next = sheets.find((w) => !results[w.id]) || sheets.find((w) => results[w.id].status !== 'mastered') || null;
  return { worksheetsDone: done, worksheetsTotal: sheets.length, mastered, percent: sheets.length ? Math.round((done / sheets.length) * 100) : 0, results, nextUp: next ? { worksheetId: next.id, title: next.title } : null };
}

function recommendations(subs, stats, age) {
  const out = [];
  const fits = TEACHING.filter((m) => !m.ages || (age >= m.ages[0] - 1 && age <= m.ages[1] + 1));
  fits.forEach((m) => worksheetsOf(m).forEach((w) => {
    const cur = stats[`${m.slug}/${w.id}`];
    if (cur && cur.status !== 'mastered') out.push({ moduleSlug: m.slug, worksheetId: w.id, title: w.title, area: w.area, reason: `Last score ${cur.last}%. Another short try builds confidence.` });
  }));
  fits.forEach((m) => {
    const w = worksheetsOf(m).find((x) => !stats[`${m.slug}/${x.id}`]);
    if (w) out.push({ moduleSlug: m.slug, worksheetId: w.id, title: w.title, area: w.area, reason: subs.length ? 'Next in the programme.' : 'A gentle first worksheet to begin with.' });
  });
  return out.slice(0, 4);
}

const publicSubmission = (s) => ({
  id: String(s._id), moduleSlug: s.moduleSlug, worksheetId: s.worksheetId, ts: s.ts, day: s.day, score: s.score, max: s.max, percent: s.percent,
  area: s.area, engagement: s.engagement ?? null, minutes: s.minutes ?? null, notes: s.notes || '',
  hasFile: !!s.fileId, fileMime: s.fileMime || null, fileName: s.fileName || null,
  marks: (s.marks || []).map((m) => ({ itemId: m.itemId, level: m.level }))
});

function insightsFor(subs, stats) {
  const sorted = [...subs].sort((a, b) => new Date(a.ts) - new Date(b.ts));
  const marks = sorted.flatMap((s) => s.marks || []).map((m) => m.level);
  const share = (level) => (marks.length ? Math.round((marks.filter((x) => x === level).length / marks.length) * 100) : null);
  const totals = {
    sessions: sorted.length, worksheets: Object.keys(stats).length, mastered: Object.values(stats).filter((x) => x.status === 'mastered').length,
    avgPercent: round0(avg(sorted.map((s) => s.percent))), independentPct: share(2), promptedPct: share(1),
    avgEngagement: round0(avg(sorted.map((s) => s.engagement))), minutes: sorted.reduce((a, s) => a + (s.minutes || 0), 0),
    lastAt: sorted.length ? sorted[sorted.length - 1].ts : null
  };
  const groups = new Map();
  sorted.forEach((s) => { const area = s.area || findWorksheet(TEACHING_BY_SLUG.get(s.moduleSlug), s.worksheetId)?.area || 'Other'; if (!groups.has(area)) groups.set(area, []); groups.get(area).push(s); });
  const areas = [...groups].map(([area, list]) => {
    const lastP = list[list.length - 1].percent;
    const before = avg(list.slice(0, -1).map((x) => x.percent));
    const areaMarks = list.flatMap((x) => x.marks || []);
    return {
      area, sessions: list.length, avgPercent: round0(avg(list.map((x) => x.percent))), lastPercent: lastP,
      independentPct: areaMarks.length ? Math.round((areaMarks.filter((m) => m.level === 2).length / areaMarks.length) * 100) : null,
      trend: list.length < 2 ? null : lastP - before >= 8 ? 'up' : lastP - before <= -8 ? 'down' : 'steady'
    };
  }).sort((a, b) => b.sessions - a.sessions);
  const notes = [];
  if (totals.independentPct !== null) notes.push({ tone: totals.independentPct >= 70 ? 'good' : 'info', text: `${totals.independentPct}% of tasks were done independently so far.` });
  if (totals.mastered) notes.push({ tone: 'good', text: `${totals.mastered} worksheet${totals.mastered === 1 ? '' : 's'} mastered.` });
  const down = areas.find((a) => a.trend === 'down');
  if (down) notes.push({ tone: 'watch', text: `${down.area} scores dipped last time. Try a shorter session.` });
  return { totals, areas, insights: notes };
}

const listSubs = (filter) => TeachingSubmission.find(filter).sort({ ts: -1 }).lean();

router.get('/children/:childId/teaching', childRoute(), async (req, res) => {
  const subs = await listSubs({ childId: req.child._id });
  const stats = statsFor(subs);
  const age = ageFrom(req.child.dob);
  const tz = req.child.timezone;
  const modules = TEACHING.map((m) => {
    const progress = moduleProgress(m, stats);
    const own = subs.filter((s) => s.moduleSlug === m.slug);
    return {
      slug: m.slug, title: m.title, area: m.area, level: m.level, ages: m.ages, summary: m.summary, order: m.order,
      agefit: !m.ages ? 'in' : age < m.ages[0] ? 'below' : age > m.ages[1] ? 'above' : 'in',
      worksheetsTotal: progress.worksheetsTotal, worksheetsDone: progress.worksheetsDone, mastered: progress.mastered, percent: progress.percent,
      avgPercent: round0(avg(own.map((s) => s.percent))),
      status: progress.worksheetsDone === 0 ? 'not_started' : progress.mastered === progress.worksheetsTotal ? 'completed' : 'in_progress',
      nextUp: progress.nextUp
    };
  });
  const ins = insightsFor(subs, stats);
  const days = new Set(subs.map((s) => s.day || dayKey(s.ts, tz)));
  let streak = 0; let d = days.has(todayKey(tz)) ? todayKey(tz) : addDays(todayKey(tz), -1);
  while (days.has(d)) { streak++; d = addDays(d, -1); }
  res.json({
    child: { id: String(req.child._id), name: req.child.name, age },
    modules,
    recommendations: recommendations(subs, stats, age),
    insights: ins.insights,
    stats: { ...ins.totals, worksheetsDone: modules.reduce((a, m) => a + m.worksheetsDone, 0), worksheetsTotal: modules.reduce((a, m) => a + m.worksheetsTotal, 0), streak },
    areas: ins.areas,
    recent: subs.slice(0, 8).map((s) => ({ ...publicSubmission(s), worksheetTitle: findWorksheet(TEACHING_BY_SLUG.get(s.moduleSlug), s.worksheetId)?.title || s.worksheetId }))
  });
});

router.get('/children/:childId/teaching/modules/:slug', childRoute(), async (req, res) => {
  const m = TEACHING_BY_SLUG.get(req.params.slug);
  if (!m) throw new HttpError(404, 'Module not found.');
  const subs = await listSubs({ childId: req.child._id, moduleSlug: m.slug });
  res.json({ module: publicTeachingModule(m), progress: moduleProgress(m, statsFor(subs)) });
});

router.get('/children/:childId/teaching/submissions', childRoute(), async (req, res) => {
  const q = parse(z.object({ moduleSlug: z.string().max(80).optional(), worksheetId: z.string().max(80).optional() }), req.query);
  const filter = { childId: req.child._id };
  if (q.moduleSlug) filter.moduleSlug = q.moduleSlug;
  if (q.worksheetId) filter.worksheetId = q.worksheetId;
  res.json((await listSubs(filter)).map(publicSubmission));
});

router.get('/children/:childId/teaching/worksheets/:slug/:wid/pdf', childRoute(), async (req, res) => {
  const m = TEACHING_BY_SLUG.get(req.params.slug);
  const w = findWorksheet(m, req.params.wid);
  if (!w) throw new HttpError(404, 'Worksheet not found.');
  const safe = (latin(req.child.name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'child').toLowerCase();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.inline === '1' ? 'inline' : 'attachment'}; filename="${w.id}-${safe}.pdf"`);
  buildWorksheetPdf(w, req.child.name, '', m).pipe(res);
});

router.post('/children/:childId/teaching/submissions', childRoute({ parentOnly: true }), upload.single('file'), async (req, res) => {
  const body = parse(z.object({
    moduleSlug: z.string().max(80), worksheetId: z.string().max(80), marks: z.string().max(5000),
    engagement: z.coerce.number().int().min(1).max(5).optional(), minutes: z.coerce.number().int().min(0).max(180).optional(),
    notes: optionalText(1000), day: dayKeySchema.optional()
  }), req.body);
  const m = TEACHING_BY_SLUG.get(body.moduleSlug);
  const w = findWorksheet(m, body.worksheetId);
  if (!w) throw new HttpError(404, 'Worksheet not found.');
  let raw;
  try { raw = JSON.parse(body.marks); } catch { throw new HttpError(400, 'marks must be JSON.'); }
  if (!raw || typeof raw !== 'object' || w.items.some((item) => ![0, 1, 2].includes(Number(raw[item.id])))) throw new HttpError(400, 'Please mark every task (0, 1 or 2).');
  if (req.file && !looksLike(req.file.mimetype, req.file.buffer)) throw new HttpError(400, 'That file does not look like the type it claims to be.');

  const marks = w.items.map((item) => ({ itemId: item.id, level: Number(raw[item.id]) }));
  const score = marks.reduce((a, x) => a + x.level, 0);
  const max = marks.length * 2;
  const percent = Math.round((score / max) * 100);
  const tz = req.child.timezone;
  const today = todayKey(tz);
  const day = body.day && body.day <= today && body.day >= addDays(today, -7) ? body.day : today;
  const previous = await TeachingSubmission.find({ childId: req.child._id, moduleSlug: m.slug, worksheetId: w.id }).select('percent').lean();
  const mastered = percent >= MASTERY;
  const newMilestone = mastered && !previous.some((p) => p.percent >= MASTERY);

  let fileFields = {};
  if (req.file) {
    const fileId = await saveUpload(req.file.buffer, { filename: req.file.originalname.slice(0, 120), contentType: req.file.mimetype, metadata: { childId: String(req.child._id) } });
    fileFields = { fileId, fileMime: req.file.mimetype, fileName: req.file.originalname.slice(0, 120), fileSize: req.file.size };
  }
  const progress = await Progress.create({ childId: req.child._id, area: w.area, score: percent, obs: `Worksheet: ${m.slug}/${w.id}`, source: 'worksheet', ts: new Date(), authorId: req.user.id });
  let milestoneId;
  if (newMilestone) {
    const ms = await Milestone.create({ childId: req.child._id, title: `${m.title}: ${w.title} mastered`, ts: new Date(), createdBy: req.user.id });
    milestoneId = ms._id;
  }
  const sub = await TeachingSubmission.create({
    childId: req.child._id, parentId: req.user.id, moduleSlug: m.slug, worksheetId: w.id, ts: new Date(), day,
    score, max, percent, area: w.area, engagement: body.engagement, minutes: body.minutes, notes: body.notes,
    marks, ...fileFields, progressId: progress._id, milestoneId
  });

  if (newMilestone) {
    await notifyTeam(req, req.child, { type: 'milestone', title: `${req.child.name} mastered a worksheet: ${w.title}`, link: '/homework' });
  } else {
    await notifyTeam(req, req.child, { type: 'homework', title: `${req.child.name} completed a worksheet: ${w.title}`, body: `Score: ${percent}%`, link: '/homework' }, { only: 'therapist' });
  }
  res.status(201).json(publicSubmission(sub.toObject()));
});

router.delete('/teaching/submissions/:id', async (req, res) => {
  const s = await loadOwned(req, TeachingSubmission, req.params.id, { parentOnly: true, notFound: 'Attempt not found.' });
  if (s.progressId) await Progress.deleteOne({ _id: s.progressId });
  if (s.milestoneId) await Milestone.deleteOne({ _id: s.milestoneId });
  await deleteUpload(s.fileId);
  await TeachingSubmission.deleteOne({ _id: s._id });
  res.json({ ok: true });
});

router.get('/teaching/submissions/:id/file', async (req, res) => {
  const s = await loadOwned(req, TeachingSubmission, req.params.id, { notFound: 'Attempt not found.' });
  if (!s.fileId) throw new HttpError(404, 'No file for this attempt.');
  res.setHeader('Content-Type', s.fileMime || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(s.fileName || 'sheet')}"`);
  const stream = uploads().openDownloadStream(new mongoose.Types.ObjectId(String(s.fileId)));
  stream.on('error', () => { if (!res.headersSent) res.status(404).json({ error: 'File not found.' }); else res.end(); });
  stream.pipe(res);
});

module.exports = router;
