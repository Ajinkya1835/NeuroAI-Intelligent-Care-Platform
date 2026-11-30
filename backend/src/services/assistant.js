// "Ask NeuroAI": answers questions about the child's own records. Common questions are answered
// from the data with simple rules (works offline, no AI needed). Open questions go to the AI only
// when the parent has switched AI on; otherwise the assistant says what it can answer.
const ai = require('./ai');
const { analyze } = require('./insights');

const fmtDay = (ts, tz) => new Date(ts).toLocaleDateString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = (ts, tz) => new Date(ts).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

const INTENTS = [
  ['triggers', /trigger|cause|set(s)? (him|her|them)? ?off|why .*(meltdown|episode)|upset/i],
  ['timing', /when|what time|time of day|morning|evening|night|weekday|which day/i],
  ['latest', /last|latest|recent|yesterday/i],
  ['routines', /routine|schedule|checklist|today'?s (plan|tasks)/i],
  ['homework', /homework|practice|assignment|task/i],
  ['notes', /note|therapist (say|said|wrote|think)|feedback|session/i],
  ['goals', /goal|progress|target|improv/i],
  ['sleep', /sleep|bed|nap|tired|mood/i],
  ['calm', /calm|help|works?|strategy|soothe|settle|sos/i],
  ['howto', /how (do|can|should) i (log|add|record|use|print|share|invite)|where (do|can) i/i]
];

function detect(message) {
  for (const [intent, re] of INTENTS) if (re.test(message)) return intent;
  return 'unknown';
}

function normalizeProfile(p) {
  const child = p.child || {};
  const episodes = p.episodes || {};
  const assignments = p.assignments || {};
  return {
    ...p,
    timezone: p.timezone || child.timezone || 'UTC',
    rangeDays: p.rangeDays || p.days || 90,
    child: { ...child, age: child.age ?? p.age },
    episodes: {
      stats: episodes.stats || episodes,
      breakdowns: episodes.breakdowns || p.breakdowns || { triggers: [], timeOfDay: [], weekday: [] },
      recent: episodes.recent || p.recentEpisodes || [],
      strategies: episodes.strategies || p.strategies || []
    },
    goals: Array.isArray(p.goals) ? p.goals : (p.goals && p.goals.items) || [],
    assignments: { ...assignments, items: assignments.items || assignments.open || [] },
    routines: p.routines || { items: [] },
    notes: p.notes || [],
    sessions: p.sessions || [],
    checkins: p.checkins || { count: 0 }
  };
}

function rules(intent, p, findings) {
  const name = (p.child.name || 'your child').trim().split(/\s+/)[0];
  const tz = p.timezone;
  const s = p.episodes.stats;
  const b = p.episodes.breakdowns;
  switch (intent) {
    case 'triggers': {
      if (!b.triggers.length) return `There are no episodes with a trigger in the last ${p.rangeDays} days.`;
      const top = b.triggers.slice(0, 3).map((t) => `${t.name} (${t.count}x, avg ${t.avgIntensity}/5)`);
      return `The most common triggers for ${name} in the last ${p.rangeDays} days are ${list(top)}.`;
    }
    case 'timing': {
      if (!s.total) return 'No episodes were logged in this period, so there is no timing pattern yet.';
      const tod = b.timeOfDay[0];
      const day = [...b.weekday].sort((x, y) => y.count - x.count)[0];
      return `Most episodes happen in the ${tod.name.toLowerCase()} (${tod.count} of ${s.total}). The busiest day is ${day.name} (${day.count}).`;
    }
    case 'latest': {
      const e = p.episodes.recent[0];
      if (!e) return 'No episodes have been logged in this period.';
      return `The latest episode was on ${fmtDay(e.ts, tz)} at ${fmtTime(e.ts, tz)}: intensity ${e.intensity}/5${e.trigger ? `, trigger "${e.trigger}"` : ''}${e.location ? ` at ${e.location}` : ''}${e.durationMinutes ? `, about ${e.durationMinutes} minutes` : ''}.`;
    }
    case 'routines': {
      const due = p.routines.items.filter((r) => r.active && r.scheduledToday);
      if (!due.length) return 'There are no routines scheduled for today.';
      const done = due.filter((r) => r.todayStatus === 'completed').map((r) => r.title);
      const pending = due.filter((r) => r.todayStatus !== 'completed').map((r) => r.title);
      return `Today: ${done.length} of ${due.length} routines done.${pending.length ? ` Still to do: ${list(pending)}.` : ' All done, well done!'}`;
    }
    case 'homework': {
      const open = p.assignments.items.filter((a) => a.status === 'open');
      if (!open.length) return 'There is no open home practice right now.';
      return `Open home practice: ${list(open.slice(0, 4).map((a) => `"${a.title}"${a.dueDate ? ` (due ${a.dueDate})` : ''}`))}.`;
    }
    case 'notes': {
      const n = p.notes.find((x) => x.authorRole === 'Therapist');
      const ses = p.sessions[0];
      if (!n && !ses) return 'There are no therapist notes or session summaries yet.';
      const parts = [];
      if (ses && ses.summary) parts.push(`Last session (${fmtDay(ses.date, tz)}): ${ses.summary}`);
      if (n) parts.push(`Latest note from ${n.author}: ${n.text}`);
      return parts.join('\n');
    }
    case 'goals': {
      const live = p.goals.filter((g) => g.status !== 'archived');
      if (!live.length) return 'No goals have been set yet. The therapist can add goals.';
      return live.slice(0, 4).map((g) => `${g.title}: ${g.currentScore === null ? 'not reviewed yet' : `${g.currentScore}/${g.targetScore}`}${g.status === 'achieved' ? ' (reached)' : ''}`).join('\n');
    }
    case 'sleep': {
      const c = p.checkins;
      if (!c.count) return 'No daily check-ins yet. Add one each morning (sleep and mood) to see sleep patterns.';
      let reply = `Over ${c.count} check-ins, average sleep is ${c.avgSleep ?? 'not recorded'} hours and average mood ${c.avgMood ?? 'not recorded'}/5.`;
      if (c.sleepLink) reply += ` After nights under ${c.sleepLink.thresholdHours}h there were ${c.sleepLink.episodesAfterShort} episodes a day vs ${c.sleepLink.episodesOtherwise} otherwise.`;
      return reply;
    }
    case 'calm': {
      const used = p.episodes.strategies.slice(0, 3).map((x) => `${x.name} (${x.timesUsed}x)`);
      if (used.length) return `The most-used calming strategies in this period are ${list(used)}.`;
      const plan = p.child.calmPlan;
      if (typeof plan === 'string' && plan.trim()) return `The calm plan on file says: ${plan.trim()}`;
      const suggestion = findings.find((f) => f.suggestion)?.suggestion;
      return suggestion || 'No calming strategies have been logged in this period yet.';
    }
    case 'howto':
      return 'You can log an episode from Episodes, add a daily sleep and mood check-in from the child dashboard, and review routines or home practice in their sections. For sharing or printing, open Reports.';
    default:
      return null;
  }
}

const HELP = 'I can answer about triggers, episode timing and the latest episode, routines, home practice, therapist notes, goals, sleep and calming strategies. Try asking about one of those.';

async function ask(profile, child, message) {
  const p = normalizeProfile(profile);
  const intent = detect(message);
  const findings = analyze(p);
  const recordReply = rules(intent, p, findings);
  if (recordReply) return { reply: recordReply, source: 'records', intent };
  if (!ai.enabledFor(child)) return { reply: HELP, source: 'help', intent };
  try {
    const reply = await ai.answer(p, findings, message);
    if (reply) return { reply, source: 'ai', intent };
  } catch (e) {
    console.warn('[assistant] AI answer unavailable:', e.message);
  }
  return { reply: HELP, source: 'help', intent };
}

module.exports = { ask, detect, rules };
