// "Learn": the parent course (lessons with 1-2 questions, a 5-question quiz per chapter).
// Progress always belongs to the signed-in parent; no ids are taken from the request.
const express = require('express');
const { LearningProgress } = require('../models');
const { requireRole } = require('../middleware/auth');
const { z, parse, dayKey: dayKeySchema, HttpError } = require('../lib/http');
const { LEARNING, LEARNING_BY_SLUG, lessonsOf, publicLearningModule } = require('../services/content');
const { todayKey, addDays } = require('../lib/dates');

const router = express.Router();
const QUIZ_MINUTES = 3;
const MASTERY = 0.8;

function summarize(m, doc) {
  const lessons = lessonsOf(m);
  const lessonIds = new Set(lessons.map((l) => l.id));
  const chapterIds = new Set(m.chapters.map((c) => c.id));
  const doneLessons = (doc?.lessons || []).filter((l) => lessonIds.has(l.subId));
  const doneQuizzes = (doc?.quizzes || []).filter((q) => chapterIds.has(q.chapterId) && q.attempts > 0);
  const lessonSet = new Set(doneLessons.map((l) => l.subId));
  const quizSet = new Set(doneQuizzes.map((q) => q.chapterId));
  const total = lessons.length + m.chapters.length;
  const done = doneLessons.length + doneQuizzes.length;
  const minutesLeft = lessons.filter((l) => !lessonSet.has(l.id)).reduce((a, l) => a + (l.minutes || 2), 0)
    + m.chapters.filter((c) => !quizSet.has(c.id)).length * QUIZ_MINUTES;
  let answered = 0, correct = 0;
  doneLessons.forEach((l) => { answered += l.total || 0; correct += l.correct || 0; });
  doneQuizzes.forEach((q) => { answered += q.total || 0; correct += q.last || 0; });
  let nextUp = null;
  for (const c of m.chapters) {
    const l = (c.subchapters || []).find((s) => !lessonSet.has(s.id));
    if (l) { nextUp = { kind: 'lesson', chapterId: c.id, id: l.id, title: l.title }; break; }
    if (!quizSet.has(c.id)) { nextUp = { kind: 'quiz', chapterId: c.id, id: c.id, title: `${c.title}: chapter quiz` }; break; }
  }
  return {
    percent: total ? Math.round((done / total) * 100) : 0, done, total, answered, correct, minutesLeft, nextUp,
    lessonsDone: doneLessons.length, lessonsTotal: lessons.length, quizzesDone: doneQuizzes.length, quizzesTotal: m.chapters.length,
    lessonSet, quizSet
  };
}

function moduleProgress(m, doc) {
  const { lessonSet, done, total, answered, correct, quizSet, ...rest } = summarize(m, doc);
  return {
    ...rest,
    completedLessons: [...lessonSet],
    lessonResults: Object.fromEntries((doc?.lessons || []).map((l) => [l.subId, { correct: l.correct, total: l.total }])),
    quizResults: Object.fromEntries((doc?.quizzes || []).map((q) => [q.chapterId, { best: q.best, last: q.last, total: q.total, attempts: q.attempts }]))
  };
}

function streakOf(days, today) {
  const set = new Set(days);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

router.use('/learning', requireRole('parent'));

router.get('/learning/overview', async (req, res) => {
  const docs = await LearningProgress.find({ parentId: req.user.id }).lean();
  const byModule = new Map(docs.map((d) => [d.moduleSlug, d]));
  const totals = { done: 0, total: 0, answered: 0, correct: 0, lessonsDone: 0, lessonsTotal: 0, quizzesDone: 0, quizzesTotal: 0, minutesLeft: 0 };
  const modules = LEARNING.map((m) => {
    const doc = byModule.get(m.slug);
    const s = summarize(m, doc);
    Object.keys(totals).forEach((k) => { totals[k] += s[k]; });
    return {
      slug: m.slug, title: m.title, level: m.level, summary: m.summary, outcomes: m.outcomes || [],
      chapters: m.chapters.length, lessons: s.lessonsTotal,
      percent: s.percent, minutesLeft: s.minutesLeft, nextUp: s.nextUp,
      status: s.percent === 0 && !doc ? 'not_started' : s.percent >= 100 ? 'completed' : 'in_progress',
      lastActiveAt: doc?.lastActiveAt || null
    };
  });
  const candidates = modules.filter((m) => m.nextUp);
  const active = candidates.filter((m) => m.status === 'in_progress').sort((a, b) => new Date(b.lastActiveAt) - new Date(a.lastActiveAt));
  const pick = active[0] || candidates[0];
  res.json({
    modules,
    continue: pick ? { moduleSlug: pick.slug, moduleTitle: pick.title, ...pick.nextUp } : null,
    stats: {
      percent: totals.total ? Math.round((totals.done / totals.total) * 100) : 0,
      lessonsDone: totals.lessonsDone, lessonsTotal: totals.lessonsTotal, quizzesDone: totals.quizzesDone, quizzesTotal: totals.quizzesTotal,
      minutesLeft: totals.minutesLeft, accuracy: totals.answered ? Math.round((totals.correct / totals.answered) * 100) : null,
      streak: streakOf(docs.flatMap((d) => d.activityDays || []), todayKey(req.user.timezone))
    }
  });
});

router.get('/learning/modules/:slug', async (req, res) => {
  const m = LEARNING_BY_SLUG.get(req.params.slug);
  if (!m) throw new HttpError(404, 'Module not found.');
  const doc = await LearningProgress.findOne({ parentId: req.user.id, moduleSlug: m.slug }).lean();
  res.json({ module: publicLearningModule(m), progress: moduleProgress(m, doc) });
});

router.post('/learning/modules/:slug/submit', async (req, res) => {
  const m = LEARNING_BY_SLUG.get(req.params.slug);
  if (!m) throw new HttpError(404, 'Module not found.');
  const body = parse(z.object({
    scope: z.enum(['lesson', 'quiz']),
    targetId: z.string().trim().max(80),
    answers: z.record(z.string().max(80), z.number().int().min(0).max(20)),
    day: dayKeySchema.optional()
  }), req.body);
  let doc = await LearningProgress.findOne({ parentId: req.user.id, moduleSlug: m.slug });
  if (!doc) doc = new LearningProgress({ parentId: req.user.id, moduleSlug: m.slug });

  let questions;
  if (body.scope === 'lesson') {
    const lesson = lessonsOf(m).find((l) => l.id === body.targetId);
    if (!lesson) throw new HttpError(404, 'Lesson not found.');
    questions = lesson.questions || [];
  } else {
    const chapter = m.chapters.find((c) => c.id === body.targetId);
    if (!chapter) throw new HttpError(404, 'Chapter not found.');
    const done = new Set(doc.lessons.map((l) => l.subId));
    if (!(chapter.subchapters || []).every((s) => done.has(s.id))) throw new HttpError(409, 'Finish the lessons in this chapter first.');
    questions = chapter.quiz || [];
  }
  if (questions.some((q) => !Number.isInteger(body.answers[q.id]))) throw new HttpError(400, 'Please answer every question.');

  const results = questions.map((q) => ({ id: q.id, choice: body.answers[q.id], correct: body.answers[q.id] === q.answer, correctIndex: q.answer, explanation: q.explanation || '' }));
  const correct = results.filter((r) => r.correct).length;
  const total = results.length;
  const now = new Date();
  if (body.scope === 'lesson') {
    const entry = doc.lessons.find((l) => l.subId === body.targetId);
    if (entry) Object.assign(entry, { correct, total, completedAt: now });
    else doc.lessons.push({ subId: body.targetId, correct, total, completedAt: now });
  } else {
    const entry = doc.quizzes.find((q) => q.chapterId === body.targetId);
    if (entry) Object.assign(entry, { best: Math.max(entry.best || 0, correct), last: correct, total, attempts: (entry.attempts || 0) + 1, lastAt: now });
    else doc.quizzes.push({ chapterId: body.targetId, best: correct, last: correct, total, attempts: 1, lastAt: now });
  }
  const today = todayKey(req.user.timezone);
  const day = body.day && body.day <= today && body.day >= addDays(today, -1) ? body.day : today;
  if (!doc.activityDays.includes(day)) doc.activityDays.push(day);
  doc.lastActiveAt = now;
  await doc.save();
  res.json({ results, correct, total, mastered: body.scope === 'quiz' && total > 0 && correct / total >= MASTERY, progress: moduleProgress(m, doc) });
});

module.exports = router;
