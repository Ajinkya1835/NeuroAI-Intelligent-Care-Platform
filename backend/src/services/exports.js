// Data portability: episodes as CSV, and a full JSON export of a child's record for the parent.
const models = require('../models');
const { dayKey } = require('../lib/dates');

const csvCell = (v) => {
  const s = Array.isArray(v) ? v.join('; ') : v === null || v === undefined ? '' : String(v);
  // neutralise spreadsheet formulas and quote everything
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

function episodesCsv(episodes, tz) {
  const header = ['Date', 'Time', 'Intensity', 'Trigger', 'Location', 'Activity', 'Environment', 'Behaviors', 'Duration (min)', 'Recovery (min)', 'Calming used', 'Response', 'Sleep (h)', 'Hunger', 'After', 'Notes', 'Logged by'];
  const rows = episodes.map((e) => [
    dayKey(e.ts, tz), new Date(e.ts).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }),
    e.intensity, e.trigger, e.location, e.activity, e.sensoryEnvironment, e.behaviors, e.durationMinutes, e.recoveryMinutes,
    e.calmingInterventions, e.response, e.sleepHours, e.hungerLevel, e.postEpisodeBehavior, e.notes, e.loggedByName
  ]);
  return '\ufeff' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const strip = (doc, ...fields) => { const o = { ...doc }; fields.forEach((f) => delete o[f]); delete o.__v; return o; };

/** Everything stored about one child (private therapist notes and session notes excluded). */
async function childExport(child) {
  const id = child._id;
  const M = models;
  const routines = await M.Routine.find({ childId: id }).lean();
  const [episodes, checkins, logs, notes, contacts, goals, progress, milestones, sessions, assignments, plans, feedback, submissions, parent, learning] = await Promise.all([
    M.Episode.find({ childId: id }).sort({ ts: 1 }).lean(),
    M.DailyCheckin.find({ childId: id }).sort({ date: 1 }).lean(),
    M.RoutineLog.find({ routineId: { $in: routines.map((r) => r._id) } }).sort({ date: 1 }).lean(),
    M.Note.find({ childId: id, visibility: { $ne: 'private' } }).sort({ ts: 1 }).lean(),
    M.Contact.find({ childId: id }).lean(),
    M.Goal.find({ childId: id }).lean(),
    M.Progress.find({ childId: id }).sort({ ts: 1 }).lean(),
    M.Milestone.find({ childId: id }).sort({ ts: 1 }).lean(),
    M.TherapySession.find({ childId: id }).sort({ date: 1 }).lean(),
    M.Assignment.find({ childId: id }).sort({ createdAt: 1 }).lean(),
    M.ActivityPlan.find({ childId: id }).lean(),
    M.ActivityFeedback.find({ childId: id }).sort({ ts: 1 }).lean(),
    M.TeachingSubmission.find({ childId: id }).sort({ ts: 1 }).lean(),
    M.User.findById(child.parentId).select('name email timezone').lean(),
    M.LearningProgress.find({ parentId: child.parentId }).lean()
  ]);
  return {
    exportedAt: new Date().toISOString(),
    format: 'neuroai-child-export/v2',
    child: strip(child, 'grants'),
    parent,
    episodes: episodes.map((e) => strip(e)),
    dailyCheckins: checkins.map((c) => strip(c)),
    routines: routines.map((r) => strip(r)),
    routineLogs: logs.map((l) => strip(l)),
    notes: notes.map((n) => strip(n)),
    contacts: contacts.map((c) => strip(c)),
    goals: goals.map((g) => strip(g)),
    progress: progress.map((p) => strip(p)),
    milestones: milestones.map((m) => strip(m)),
    therapySessions: sessions.map((s) => strip(s, 'privateNotes')),
    homePractice: assignments.map((a) => strip(a)),
    activityPlan: plans.map((x) => strip(x)),
    activityFeedback: feedback.map((x) => strip(x)),
    worksheetAttempts: submissions.map((s) => strip(s, 'file')),
    parentLearning: learning.map((l) => strip(l))
  };
}

module.exports = { episodesCsv, childExport, csvCell };
