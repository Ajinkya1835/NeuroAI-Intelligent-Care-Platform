// The child "profile": one live snapshot of everything recorded about a child, computed in the
// family's timezone. Insights, the assistant, the dashboard and the PDF report all build on it.
const config = require('../config');
const {
  Episode, DailyCheckin, Note, Contact, Milestone, ActivityFeedback, Activity, TeachingSubmission,
  LearningProgress, TherapySession, Assignment, User
} = require('../models');
const { DAY_MS, WEEKDAYS, dayKey, hourOf, weekdayOf, addDays, lastDays, todayKey, ageFrom, partOfDay } = require('../lib/dates');
const { avg, round1, round0, counts, median } = require('../lib/stats');
const { routineWeek } = require('./routines');
const { goalsFor, goalTotals } = require('./goals');

const visibleNotesFilter = (viewer) => (viewer && viewer.role === 'therapist' ? {} : { visibility: { $ne: 'private' } });

function episodeStats(eps, tz) {
  if (!eps.length) return { total: 0, avgIntensity: null, trend: 'none', daysSinceLast: null, lastEpisodeAt: null };
  const sorted = [...eps].sort((a, b) => new Date(a.ts) - new Date(b.ts));
  const half = Math.floor(sorted.length / 2) || 1;
  const firstAvg = avg(sorted.slice(0, half).map((e) => e.intensity));
  const lastAvg = avg(sorted.slice(half).map((e) => e.intensity));
  const change = firstAvg !== null && lastAvg !== null && sorted.length >= 4 ? lastAvg - firstAvg : 0;
  const last = sorted[sorted.length - 1];
  return {
    total: eps.length,
    avgIntensity: round1(avg(eps.map((e) => e.intensity))),
    avgDuration: round1(avg(eps.map((e) => e.durationMinutes))),
    avgRecovery: round1(avg(eps.map((e) => e.recoveryMinutes))),
    firstHalfAvgIntensity: round1(firstAvg),
    recentAvgIntensity: round1(lastAvg),
    trend: change <= -0.5 ? 'improving' : change >= 0.5 ? 'worsening' : 'stable',
    lastEpisodeAt: last.ts,
    daysSinceLast: Math.max(0, Math.round((Date.parse(`${todayKey(tz)}T12:00:00Z`) - Date.parse(`${dayKey(last.ts, tz)}T12:00:00Z`)) / DAY_MS))
  };
}

function weeklySeries(eps, tz) {
  const weeks = new Map();
  eps.forEach((e) => {
    const key = dayKey(e.ts, tz);
    const monday = addDays(key, -((weekdayOf(e.ts, tz) + 6) % 7));
    const w = weeks.get(monday) || { week: monday, episodes: 0, sum: 0, minutes: 0 };
    w.episodes++; w.sum += e.intensity; w.minutes += e.durationMinutes || 0;
    weeks.set(monday, w);
  });
  return [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week))
    .map((w) => ({ week: w.week, episodes: w.episodes, avgIntensity: round1(w.sum / w.episodes), totalMinutes: w.minutes }));
}

function breakdowns(eps, tz) {
  const intensityBy = (key) => {
    const m = {};
    eps.forEach((e) => { const k = key(e); if (k) (m[k] ||= []).push(e.intensity); });
    return m;
  };
  const trig = intensityBy((e) => e.trigger);
  const groupAvg = (m) => Object.entries(m).filter(([_, v]) => v.length).map(([name, v]) => ({ name, count: v.length, avgIntensity: round1(avg(v)) }));
  return {
    triggers: counts(eps.map((e) => e.trigger)).map((t) => ({ ...t, avgIntensity: round1(avg(trig[t.name] || [])) })),
    locations: counts(eps.map((e) => e.location)),
    environments: counts(eps.map((e) => e.sensoryEnvironment)),
    behaviors: counts(eps.flatMap((e) => e.behaviors || [])),
    timeOfDay: counts(eps.map((e) => partOfDay(hourOf(e.ts, tz)))),
    hourly: counts(eps.map((e) => hourOf(e.ts, tz))).map((h) => ({ hour: Number(h.name), count: h.count })).sort((a, b) => a.hour - b.hour),
    weekday: WEEKDAYS.map((name, i) => ({ name, count: eps.filter((e) => weekdayOf(e.ts, tz) === i).length })),
    bySleep: groupAvg(intensityBy((e) => (typeof e.sleepHours === 'number' ? (e.sleepHours < 8 ? 'under 8h' : '8h or more') : null))),
    byHunger: groupAvg(intensityBy((e) => e.hungerLevel))
  };
}

function strategyEffectiveness(eps) {
  const m = {};
  eps.forEach((e) => (e.calmingInterventions || []).forEach((s) => {
    const x = (m[s] ||= { used: 0, intensity: [], recovery: [] });
    x.used++; x.intensity.push(e.intensity);
    if (typeof e.recoveryMinutes === 'number') x.recovery.push(e.recoveryMinutes);
  }));
  return Object.entries(m).map(([name, x]) => ({
    name, timesUsed: x.used, avgIntensity: round1(avg(x.intensity)), avgRecoveryMinutes: round1(avg(x.recovery))
  })).sort((a, b) => b.timesUsed - a.timesUsed);
}

/** Sleep / mood from daily check-ins, and how short nights line up with episodes the same day. */
function checkinSummary(checkins, eps, tz, days) {
  const recent = lastDays(days, tz);
  const inRange = checkins.filter((c) => c.date >= recent[recent.length - 1]);
  const sleep = inRange.filter((c) => typeof c.sleepHours === 'number');
  const epByDay = {};
  eps.forEach((e) => { const k = dayKey(e.ts, tz); epByDay[k] = (epByDay[k] || 0) + 1; });
  
  let sleepLink = null;
  if (sleep.length >= 8) {
    const mid = median(sleep.map((c) => c.sleepHours));
    const short = sleep.filter((c) => c.sleepHours < mid);
    const rest = sleep.filter((c) => c.sleepHours >= mid);
    if (short.length >= 3 && rest.length >= 3) {
      const rate = (list) => list.reduce((a, c) => a + (epByDay[c.date] || 0), 0) / list.length;
      sleepLink = { thresholdHours: mid, shortNights: short.length, otherNights: rest.length, episodesAfterShort: round1(rate(short)), episodesOtherwise: round1(rate(rest)) };
    }
  }
  
  const moodNow = avg(inRange.filter((c) => c.date >= recent[Math.min(6, recent.length - 1)]).map((c) => c.mood));
  const moodBefore = avg(inRange.filter((c) => c.date < recent[Math.min(6, recent.length - 1)] && c.date >= recent[Math.min(13, recent.length - 1)]).map((c) => c.mood));
  
  return {
    count: inRange.length,
    loggedToday: checkins.some((c) => c.date === recent[0]),
    avgSleep: round1(avg(sleep.map((c) => c.sleepHours))),
    avgMood: round1(avg(inRange.map((c) => c.mood))),
    moodLast7: round1(moodNow),
    moodPrev7: round1(moodBefore),
    medsGivenPct: (() => { const m = inRange.filter((c) => c.medsTaken === true || c.medsTaken === false); return m.length ? Math.round((m.filter((c) => c.medsTaken).length / m.length) * 100) : null; })(),
    sleepLink,
    series: [...inRange].sort((a, b) => a.date.localeCompare(b.date)).map((c) => ({
      date: c.date, sleepHours: c.sleepHours ?? null, mood: c.mood ?? null, episodes: epByDay[c.date] || 0
    }))
  };
}

async function worksheetSummary(childId) {
  const subs = await TeachingSubmission.find({ childId }).select('-marks').sort({ ts: -1 }).lean();
  return {
    total: subs.length,
    avgPercent: round0(avg(subs.map((s) => s.percent))),
    avgEngagement: round1(avg(subs.map((s) => s.engagement))),
    totalMinutes: subs.reduce((a, s) => a + (s.minutes || 0), 0),
    lastAt: subs[0] ? subs[0].ts : null,
    recent: subs.slice(0, 6).map((s) => ({ _id: s._id, moduleSlug: s.moduleSlug, worksheetId: s.worksheetId, area: s.area, ts: s.ts, percent: s.percent, engagement: s.engagement ?? null }))
  };
}

async function learningSummary(parentId) {
  const lps = await LearningProgress.find({ parentId }).lean();
  if (!lps.length) return { modulesStarted: 0, lessonsDone: 0, quizzesTaken: 0, lastActiveAt: null };
  return {
    modulesStarted: lps.length,
    lessonsDone: lps.reduce((a, l) => a + (l.lessons || []).length, 0),
    quizzesTaken: lps.reduce((a, l) => a + (l.quizzes || []).reduce((x, q) => x + (q.attempts || 0), 0), 0),
    lastActiveAt: lps.map((l) => l.lastActiveAt).filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0] || null
  };
}

/**
 * @param child  lean child document (with timezone)
 * @param opts   { days = 90, viewer = req.user }
 */
async function buildProfile(child, { days = 90, viewer } = {}) {
  const tz = child.timezone || config.defaultTimezone;
  const since = new Date(Date.now() - days * DAY_MS);
  const isTherapist = viewer && viewer.role === 'therapist';

  const [allEpisodes, notes, contacts, feedback, routines, goals, milestones, worksheets, checkins, sessions, assignments, parent, therapists] = await Promise.all([
    Episode.find({ childId: child._id }).sort({ ts: -1 }).lean(),
    Note.find({ childId: child._id, ...visibleNotesFilter(viewer) }).sort({ ts: -1 }).limit(50).lean(),
    Contact.find({ childId: child._id }).sort({ role: 1, name: 1 }).lean(),
    ActivityFeedback.find({ childId: child._id }).sort({ ts: -1 }).limit(30).lean(),
    routineWeek(child),
    goalsFor(child._id),
    Milestone.find({ childId: child._id }).sort({ ts: -1 }).lean(),
    worksheetSummary(child._id),
    DailyCheckin.find({ childId: child._id }).sort({ date: -1 }).limit(400).lean(),
    TherapySession.find({ childId: child._id }).sort({ date: -1 }).limit(20).lean(),
    Assignment.find({ childId: child._id }).sort({ createdAt: -1 }).lean(),
    User.findById(child.parentId).select('name email').lean(),
    User.find({ _id: { $in: child.grants || [] } }).select('name email').lean()
  ]);

  const episodes = allEpisodes.filter((e) => new Date(e.ts) >= since);
  const activityDocs = feedback.length ? await Activity.find({ _id: { $in: feedback.map((f) => f.activityId) } }).lean() : [];
  const activityById = Object.fromEntries(activityDocs.map((a) => [String(a._id), a]));
  const learning = await learningSummary(child.parentId);
  const today = todayKey(tz);
  const openAssignments = assignments.filter((a) => a.status === 'open');
  const stats = episodeStats(episodes, tz);
  const weekly = weeklySeries(episodes, tz);
  const episodeBreakdowns = breakdowns(episodes, tz);
  const strategies = strategyEffectiveness(episodes);
  const checkinData = checkinSummary(checkins, episodes, tz, days);
  const goalStats = goalTotals(goals);
  const latest = [...episodes, ...checkins, ...sessions, ...assignments, ...milestones]
    .map((x) => x.updatedAt || x.ts || x.date || x.completedAt).filter(Boolean)
    .map((x) => new Date(x).getTime()).sort((a, b) => b - a)[0] || 0;
  const dataVersion = `${String(child._id)}:${new Date(child.updatedAt || 0).getTime()}:${latest}:${episodes.length}:${checkins.length}:${goals.length}`;
  const visibleSessions = isTherapist ? sessions : sessions.map(({ privateNotes, ...session }) => session);

  return {
    generatedAt: new Date(),
    today,
    days,
    rangeDays: days,
    timezone: tz,
    age: ageFrom(child.dob),
    dataVersion,
    recentEpisodes: episodes.slice(0, 6),
    episodes: { stats, breakdowns: episodeBreakdowns, weekly, recent: episodes.slice(0, 6), strategies },
    weeklySeries: weekly,
    breakdowns: episodeBreakdowns,
    strategies,
    checkins: checkinData,
    routines,
    goals,
    goalTotals: goalStats,
    worksheets,
    learning,
    sessions: visibleSessions,
    assignments: { open: openAssignments, done: assignments.filter((a) => a.status === 'done').length, recentDone: assignments.filter((a) => a.status === 'done').slice(0, 5) },
    notes,
    contacts,
    milestones,
    activities: feedback.map((f) => ({ ...f, activity: activityById[String(f.activityId)] || null })),
    team: { parent, therapists },
    child: {
      name: child.name, dob: child.dob, age: ageFrom(child.dob), timezone: tz, pronouns: child.pronouns,
      communication: child.communication, interests: child.interests || [], primaryTriggers: child.primaryTriggers || [],
      calmingStrategies: child.calmingStrategies || [], calmPlan: child.calmPlan, aiEnabled: child.aiEnabled
    }
  };
}

module.exports = { buildProfile, visibleNotesFilter };
