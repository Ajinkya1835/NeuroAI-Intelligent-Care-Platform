// Activity library with a per-child "fit" score, favourites, a simple plan, and feedback.
const express = require('express');
const { Activity, ActivityPlan, ActivityFeedback } = require('../models');
const { childRoute } = require('../middleware/access');
const { z, parse, objectId, optionalText, dayKey: dayKeySchema, HttpError, id } = require('../lib/http');
const { ageFrom, todayKey, dayKey, addDays } = require('../lib/dates');

const router = express.Router();
const RATINGS = ['Completed', 'Enjoyed', 'Partly done', 'Too Difficult', 'Not today'];

function fitFor(activity, child, feedback) {
  const age = ageFrom(child.dob);
  const interests = (child.interests || []).map((i) => i.toLowerCase());
  const mine = feedback.filter((f) => String(f.activityId) === String(activity._id));
  const last = mine[0];
  let fit = 50;
  const why = [];
  const minOk = activity.minAge == null || age >= activity.minAge;
  const maxOk = activity.maxAge == null || age <= activity.maxAge;
  if (minOk && maxOk) { fit += 20; why.push(`Suits age ${age}`); } else fit -= 25;
  if ((activity.tags || []).includes('calming') || activity.category === 'Regulation') { fit += 10; why.push('Helps regulation'); }
  const text = `${activity.title} ${activity.description || ''} ${(activity.tags || []).join(' ')}`.toLowerCase();
  if (interests.some((i) => i && text.includes(i.split(' ')[0]))) { fit += 15; why.push('Matches an interest'); }
  if (mine.some((f) => f.rating === 'Completed' || f.rating === 'Enjoyed')) fit += 5;
  if (last && /difficult/i.test(last.rating)) { fit -= 20; why.push('Was too hard last time'); }
  return { fit: Math.max(0, Math.min(100, fit)), why, mine, last };
}

router.get('/children/:childId/activities', childRoute(), async (req, res) => {
  const child = req.child;
  const tz = child.timezone;
  const [acts, plans, feedback] = await Promise.all([
    Activity.find().sort({ title: 1 }).lean(),
    ActivityPlan.find({ childId: child._id }).lean(),
    ActivityFeedback.find({ childId: child._id }).sort({ ts: -1 }).lean()
  ]);
  const today = todayKey(tz);
  const items = acts.map((a) => {
    const { fit, why, mine, last } = fitFor(a, child, feedback);
    const fav = plans.find((p) => p.kind === 'favorite' && String(p.activityId) === String(a._id));
    const planned = plans.filter((p) => p.kind === 'planned' && String(p.activityId) === String(a._id) && !p.done && p.date >= addDays(today, -1)).sort((x, y) => x.date.localeCompare(y.date))[0];
    return {
      ...a, fit, why, favoriteId: fav ? fav._id : null, plannedId: planned ? planned._id : null, plannedDate: planned ? planned.date : null,
      timesCompleted: mine.filter((f) => f.rating === 'Completed' || f.rating === 'Enjoyed').length,
      lastRating: last ? last.rating : null, lastNote: last ? last.notes : null, lastAt: last ? last.ts : null
    };
  }).sort((a, b) => b.fit - a.fit || a.title.localeCompare(b.title));
  res.json({
    today,
    ratings: RATINGS,
    items,
    categories: [...new Set(acts.map((a) => a.category).filter(Boolean))].sort(),
    plan: items.filter((i) => i.plannedId).sort((a, b) => String(a.plannedDate).localeCompare(String(b.plannedDate))),
    history: feedback.slice(0, 20).map((f) => ({ ...f, title: acts.find((a) => String(a._id) === String(f.activityId))?.title || 'Activity' })),
    completedThisWeek: feedback.filter((f) => (f.rating === 'Completed' || f.rating === 'Enjoyed') && Date.now() - new Date(f.ts) < 7 * 864e5).length
  });
});

router.post('/children/:childId/activity-plan', childRoute({ parentOnly: true }), async (req, res) => {
  const body = parse(z.object({ activityId: objectId, kind: z.enum(['favorite', 'planned']), date: dayKeySchema.optional() }), req.body);
  if (!(await Activity.exists({ _id: body.activityId }))) throw new HttpError(404, 'Activity not found.');
  if (body.kind === 'favorite') {
    const existing = await ActivityPlan.findOneAndDelete({ childId: req.child._id, activityId: body.activityId, kind: 'favorite' });
    if (existing) return res.json({ favorite: false });
    const doc = await ActivityPlan.create({ childId: req.child._id, activityId: body.activityId, kind: 'favorite' });
    return res.status(201).json({ favorite: true, plan: doc });
  }
  const date = body.date || todayKey(req.child.timezone);
  const doc = await ActivityPlan.findOneAndUpdate(
    { childId: req.child._id, activityId: body.activityId, kind: 'planned', date },
    { $set: { done: false } }, { upsert: true, new: true }
  );
  res.status(201).json({ plan: doc });
});

router.patch('/children/:childId/activity-plan/:planId', childRoute({ parentOnly: true }), async (req, res) => {
  const { done } = parse(z.object({ done: z.boolean() }), req.body);
  const plan = await ActivityPlan.findOneAndUpdate({ _id: id(req.params.planId), childId: req.child._id }, { $set: { done } }, { new: true }).lean();
  if (!plan) throw new HttpError(404, 'Plan item not found.');
  res.json(plan);
});

router.delete('/children/:childId/activity-plan/:planId', childRoute({ parentOnly: true }), async (req, res) => {
  await ActivityPlan.deleteOne({ _id: id(req.params.planId), childId: req.child._id });
  res.json({ ok: true });
});

router.post('/children/:childId/activity-feedback', childRoute({ parentOnly: true }), async (req, res) => {
  const body = parse(z.object({ activityId: objectId, rating: z.enum(RATINGS), notes: optionalText(500) }), req.body);
  if (!(await Activity.exists({ _id: body.activityId }))) throw new HttpError(404, 'Activity not found.');
  const fb = await ActivityFeedback.create({ ...body, childId: req.child._id, loggedBy: req.user.id });
  if (body.rating === 'Completed' || body.rating === 'Enjoyed') {
    await ActivityPlan.updateMany({ childId: req.child._id, activityId: body.activityId, kind: 'planned', date: { $lte: todayKey(req.child.timezone) }, done: false }, { $set: { done: true } });
  }
  res.status(201).json(fb);
});

module.exports = router;
