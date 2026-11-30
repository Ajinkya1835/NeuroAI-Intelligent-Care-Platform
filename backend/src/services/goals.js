// One definition of goal progress, used by every screen (parent views, therapist caseload,
// insights, reports), so they can never disagree.
//
// - currentScore = the latest THERAPIST review of this goal (Progress.source = 'therapist', goalId)
// - practice     = home worksheet scores in the goal's area (Progress.source = 'worksheet')
//                  shown next to the goal as supporting evidence but never counted as a review
const { Goal, Progress } = require('../models');
const { avg, round0 } = require('../lib/stats');

function goalProgress(goal, progressList) {
  const byTime = (a, b) => new Date(a.ts) - new Date(b.ts);
  const reviews = progressList
    .filter((p) => p.source !== 'worksheet' && p.goalId && String(p.goalId) === String(goal._id) && typeof p.score === 'number')
    .sort(byTime);
  const practice = progressList
    .filter((p) => p.source === 'worksheet' && p.area && p.area === goal.area && typeof p.score === 'number')
    .sort(byTime);
  const latest = reviews[reviews.length - 1] || null;
  const current = latest ? latest.score : null;
  const target = goal.targetScore || 100;
  const achieved = current !== null && current >= target;
  const recentPractice = practice.slice(-5);
  const latestPractice = recentPractice[recentPractice.length - 1] || null;
  return {
    _id: goal._id,
    area: goal.area || '',
    title: goal.title || '',
    description: goal.description || '',
    targetScore: target,
    status: goal.status === 'archived' ? 'archived' : achieved ? 'achieved' : 'active',
    currentScore: current,
    percentOfTarget: current === null ? null : round0((current / target) * 100),
    lastReviewAt: latest ? latest.ts : null,
    reviews: reviews.length,
    history: reviews.map((p) => ({ ts: p.ts, score: p.score, obs: p.obs || '' })),
    practice: {
      sessions: practice.length,
      avgPercent: round0(avg(recentPractice.map((p) => p.score))),
      lastAt: latestPractice ? latestPractice.ts : null
    }
  };
}

async function goalsFor(childId) {
  const [goals, progress] = await Promise.all([
    Goal.find({ childId }).lean(),
    Progress.find({ childId }).sort({ ts: 1 }).lean()
  ]);
  return goals.map((goal) => goalProgress(goal, progress));
}

function goalTotals(goals) {
  const closest = goals.filter((goal) => goal.status === 'active').sort((a, b) => (b.percentOfTarget ?? -1) - (a.percentOfTarget ?? -1))[0] || null;
  return { total: goals.filter((goal) => goal.status !== 'archived').length, achieved: goals.filter((goal) => goal.status === 'achieved').length, closest };
}

module.exports = { goalsFor, goalProgress, goalTotals };
