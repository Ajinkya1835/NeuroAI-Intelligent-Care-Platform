// Pattern engine: profile in, plain-language findings out. Pure and deterministic, so it works
// with no AI provider at all. Findings never contain the child's name (they are reused in the
// optional AI prompt). kind: 'watch' (needs attention) | 'positive' | 'info'.
const { pct } = require('../lib/stats');

function analyze(p) {
  const out = [];
  const add = (id, kind, title, detail, suggestion = null, area = 'general') => out.push({ id, kind, title, detail, suggestion, area });
  const episodes = p?.episodes || {};
  const s = episodes.stats || {};
  const b = episodes.breakdowns || {};
  const total = Number(s.total) || 0;

  if (!total) {
    add('no-episodes', 'info', 'No episodes in this period', `Nothing was logged in the last ${p?.rangeDays || p?.days || 90} days.`, 'Keep logging episodes, even short ones, so patterns can be found.', 'episodes');
  } else {
    if (s.trend === 'improving') add('trend', 'positive', 'Episodes are getting milder', `Average intensity moved from ${s.firstHalfAvgIntensity} to ${s.recentAvgIntensity} out of 5.`, 'Keep the current supports going; they appear to be working.', 'episodes');
    else if (s.trend === 'worsening') add('trend', 'watch', 'Episodes are getting more intense', `Average intensity rose from ${s.firstHalfAvgIntensity} to ${s.recentAvgIntensity} out of 5.`, 'Look at recent changes (sleep, school, routine) and talk them through with the therapist.', 'episodes');
    else add('trend', 'info', 'Intensity is steady', `Average intensity is ${s.avgIntensity}/5 across ${total} episodes.`, null, 'episodes');

    if (s.daysSinceLast >= 7) add('calm-streak', 'positive', `${s.daysSinceLast} days since the last episode`, 'A longer calm stretch than usual.', 'Note what has been different lately so it can be repeated.', 'episodes');
    const trigger = (b.triggers || [])[0];
    if (trigger && total >= 2) add('top-trigger', 'watch', `${trigger.name} is a common trigger`, `It was linked to ${trigger.count} episodes.`, 'Discuss ways to reduce exposure or prepare ahead.', 'triggers');
    const time = [...(b.timeOfDay || [])].sort((a, x) => x.count - a.count)[0];
    if (time && time.count >= 2 && time.count / total >= 0.4) {
      add('time-pattern', 'info', 'Episodes cluster at a certain time', `${time.name} accounts for ${pct(time.count, total)}% of logged episodes.`, 'Try preparing a predictable transition or support before this period.', 'timing');
    }
    const behavior = (b.behaviors || [])[0];
    if (behavior && behavior.count >= 3) add('common-behavior', 'info', 'A repeated response is being logged', `${behavior.name} appeared in ${behavior.count} episodes.`, 'Record what happened just before and what helped recovery.', 'behavior');
  }

  const checkins = p?.checkins || {};
  const sleep = checkins.sleepLink;
  if (total && sleep && sleep.episodesAfterShort > sleep.episodesOtherwise) {
    add('sleep-link', 'watch', 'Short sleep may be worth noticing', `Episodes averaged ${sleep.episodesAfterShort} after shorter nights and ${sleep.episodesOtherwise} after other nights.`, 'Treat this as a pattern to discuss, not proof of cause; keep the sleep routine supportive.', 'sleep');
  }
  const routines = p?.routines || {};
  if (typeof routines.adherencePct === 'number') {
    if (routines.adherencePct >= 80) add('routine-consistency', 'positive', 'Routines are being followed consistently', `${routines.adherencePct}% of tracked routine steps were completed.`, 'Keep routines flexible and use the steps that help most.', 'routines');
    else if (routines.adherencePct < 50 && routines.trackedDays >= 5) add('routine-support', 'info', 'Routine tracking is light', `${routines.adherencePct}% of tracked steps were completed.`, 'Choose one short routine to simplify together; missed steps are information, not failure.', 'routines');
  }
  if (checkins.moodLast7 != null && checkins.moodPrev7 != null) {
    const delta = checkins.moodLast7 - checkins.moodPrev7;
    if (delta <= -0.8) add('mood-change', 'watch', 'Recent mood scores are lower', `The last-week average was ${checkins.moodLast7}, compared with ${checkins.moodPrev7} the week before.`, 'Check in gently and share sustained changes with the care team.', 'checkins');
    else if (delta >= 0.8) add('mood-improving', 'positive', 'Recent mood scores are higher', `The last-week average was ${checkins.moodLast7}, compared with ${checkins.moodPrev7} the week before.`, 'Notice which supports have been comfortable and helpful.', 'checkins');
  }

  const goals = Array.isArray(p?.goals) ? p.goals : [];
  const activeGoals = goals.filter((goal) => goal.status === 'active');
  const achievedGoals = goals.filter((goal) => goal.status === 'achieved');
  if (achievedGoals.length) {
    add('goals-achieved', 'positive', 'A goal has reached its target', `${achievedGoals.length} goal${achievedGoals.length === 1 ? '' : 's'} reached the recorded target.`, 'Celebrate the progress and agree on the next small step with the care team.', 'goals');
  } else {
    const measurable = activeGoals
      .filter((goal) => Number.isFinite(goal.currentScore) && Number.isFinite(goal.targetScore) && goal.targetScore > 0)
      .map((goal) => ({ ...goal, progress: pct(goal.currentScore, goal.targetScore) }))
      .sort((a, b) => b.progress - a.progress)[0];
    if (measurable) {
      const progress = Math.max(0, Math.min(100, measurable.progress));
      add('goal-progress', 'info', 'Goal progress is being tracked', `${measurable.title} is at ${progress}% of its target.`, 'Review progress together and adjust the next step if needed.', 'goals');
    } else if (activeGoals.length) {
      add('goal-review', 'info', 'Active goals are ready for a review', `${activeGoals.length} active goal${activeGoals.length === 1 ? ' has' : 's have'} no recorded score yet.`, 'Add an observation when it is useful; avoid turning every moment into a measurement.', 'goals');
    }
  }

  const worksheets = p?.worksheets || {};
  if (worksheets.total > 0 && typeof worksheets.avgPercent === 'number') {
    add('worksheet-progress', worksheets.avgPercent >= 80 ? 'positive' : 'info', 'Home practice has recorded results', `${worksheets.total} worksheet${worksheets.total === 1 ? '' : 's'} averaged ${worksheets.avgPercent}%.`, 'Use the activities that feel engaging; scores are one observation, not the whole picture.', 'learning');
  }
  return out;
}

function ruleBasedSummary(p, findings = analyze(p)) {
  const days = p?.rangeDays || p?.days || 90;
  const summary = findings.length
    ? findings.slice(0, 3).map((f) => f.detail).join(' ')
    : 'There is not enough recent information to identify a clear pattern yet. Keep recording observations when it is useful.';
  const suggestions = findings.filter((f) => f.suggestion).slice(0, 5).map((f) => ({
    title: f.title, why: f.detail, how: f.suggestion
  }));
  if (!suggestions.length) suggestions.push({
    title: 'Keep a simple record', why: `There are few observations in the last ${days} days.`,
    how: 'Add a short note after a meaningful day or episode; there is no need to record everything.'
  });
  return { summary, suggestions };
}

module.exports = { analyze, ruleBasedSummary };
