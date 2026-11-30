const { Routine, RoutineLog } = require('../models');
const { todayKey, addDays, lastDays, dayKey, weekdayOfKey } = require('../lib/dates');
const { avg } = require('../lib/stats');

/** The full routine schedule and history for the current week, used by the UI. */
async function routineWeek(child) {
  const routines = await Routine.find({ childId: child._id, active: true }).sort({ scheduleTime: 1, title: 1 }).lean();
  if (!routines.length) return { date: todayKey(child.timezone), items: [], today: { total: 0, done: 0 }, adherencePct: null, bestStreak: 0, needsAttention: [], mostSkipped: null };

  const days = lastDays(14, child.timezone).reverse();
  const logs = await RoutineLog.find({ routineId: { $in: routines.map((r) => r._id) }, date: { $gte: days[0] } }).lean();
  const logsByRoutine = {};
  logs.forEach((l) => {
    if (!logsByRoutine[l.routineId]) logsByRoutine[l.routineId] = {};
    logsByRoutine[l.routineId][l.date] = l.status;
  });

  const items = routines.map((r) => {
    const scheduledDays = r.days || [0, 1, 2, 3, 4, 5, 6];
    const grid = days.map((d) => {
      const scheduled = scheduledDays.includes(weekdayOfKey(d));
      const status = logsByRoutine[r._id]?.[d] || (scheduled ? 'pending' : null);
      return { date: d, scheduled, status };
    });

    const week = grid.slice(-7);
    const done = week.filter((g) => g.status === 'completed').length;
    const tracked = week.filter((g) => g.status === 'completed' || g.status === 'skipped').length;
    
    let streak = 0;
    for (const g of grid) {
      if (!g.scheduled) continue;
      if (g.status === 'completed') streak++;
      else if (g.date === days[0] && g.status !== 'skipped') continue; // today is not over yet
      else break;
    }

    return {
      _id: r._id, title: r.title, category: r.category || '', scheduleTime: r.scheduleTime || '', steps: r.steps || [],
      supports: r.supports || '', days: scheduledDays, active: r.active !== false,
      todayStatus: grid[0].status, scheduledToday: grid[0].scheduled,
      week: grid.slice(0, 7).reverse(), streak, doneThisWeek: done,
      adherencePct: tracked ? Math.round((done / tracked) * 100) : null,
      skipped14: grid.slice(0, 14).filter((g) => g.status === 'skipped').length
    };
  });

  const active = items.filter((i) => i.active);
  const today = active.filter((i) => i.scheduledToday);
  const rated = active.filter((i) => i.adherencePct !== null);
  
  return {
    date: days[0],
    items,
    today: { total: today.length, done: today.filter((i) => i.todayStatus === 'completed').length },
    adherencePct: rated.length ? Math.round(avg(rated.map((i) => i.adherencePct))) : null,
    bestStreak: Math.max(0, ...active.map((i) => i.streak)),
    needsAttention: active.filter((i) => i.skipped14 >= 2).sort((a, b) => b.skipped14 - a.skipped14).slice(0, 3)
      .map((i) => ({ _id: i._id, title: i.title, skipped: i.skipped14 })),
    mostSkipped: (() => { const t = [...active].sort((a, b) => b.skipped14 - a.skipped14)[0]; return t && t.skipped14 ? t.title : null; })()
  };
}

/** Per-day adherence (completed / tracked) for the last `n` days, keyed by date. */
async function adherenceByDay(child, n) {
  const routines = await Routine.find({ childId: child._id }).select('_id').lean();
  if (!routines.length) return {};
  const days = lastDays(n, child.timezone);
  const logs = await RoutineLog.find({ routineId: { $in: routines.map((r) => r._id) }, date: { $gte: days[days.length - 1] } }).lean();
  const out = {};
  logs.forEach((l) => {
    if (l.status === 'pending') return;
    const x = (out[l.date] ||= { completed: 0, tracked: 0 });
    x.tracked++;
    if (l.status === 'completed') x.completed++;
  });
  return out;
}

module.exports = { routineWeek, adherenceByDay };
