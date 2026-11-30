// Timezone-aware date helpers. Every "day" in NeuroAI is a calendar day in the family's
// timezone (Child.timezone), never a UTC day. A day is stored as a 'YYYY-MM-DD' string.
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const formatters = new Map();
function formatter(tz) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });
    formatters.set(tz, f);
  }
  return f;
}

function parts(date, tz) {
  const out = {};
  for (const p of formatter(tz).formatToParts(new Date(date))) out[p.type] = p.value;
  return { year: +out.year, month: +out.month, day: +out.day, hour: +out.hour % 24, minute: +out.minute, second: +out.second };
}

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' of `date` in timezone `tz`. */
function dayKey(date, tz) {
  const p = parts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

const todayKey = (tz) => dayKey(new Date(), tz);

/** Hour 0-23 of `date` in `tz`. */
const hourOf = (date, tz) => parts(date, tz).hour;

/** 0 = Sunday ... 6 = Saturday, for a 'YYYY-MM-DD' key. */
const weekdayOfKey = (key) => new Date(`${key}T12:00:00Z`).getUTCDay();

/** 0 = Sunday ... 6 = Saturday of `date` in `tz`. */
const weekdayOf = (date, tz) => weekdayOfKey(dayKey(date, tz));

function addDays(key, n) {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY_MS);

function offsetMs(instant, tz) {
  const p = parts(instant, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The UTC instant of local time `hh:mm` on day `key` in `tz` (DST-safe). */
function zonedTime(key, time, tz) {
  const [y, m, d] = key.split('-').map(Number);
  const [hh, mm] = (time || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh || 0, mm || 0);
  const first = offsetMs(new Date(guess), tz);
  let result = guess - first;
  const second = offsetMs(new Date(result), tz);
  if (second !== first) result = guess - second;
  return new Date(result);
}

const startOfDay = (key, tz) => zonedTime(key, '00:00', tz);
const endOfDay = (key, tz) => new Date(startOfDay(addDays(key, 1), tz).getTime() - 1);

/** Last `n` day keys ending today (today first). */
const lastDays = (n, tz) => { const t = todayKey(tz); return Array.from({ length: n }, (_, i) => addDays(t, -i)); };

/** Whole years between dob and now (correct before/after the birthday). */
function ageFrom(dob, now = new Date()) {
  if (!dob) return null;
  const d = new Date(dob);
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

function partOfDay(hour) {
  if (hour < 6) return 'Night';
  if (hour < 11) return 'Morning';
  if (hour < 14) return 'Midday';
  if (hour < 17) return 'Afternoon';
  if (hour < 21) return 'Evening';
  return 'Night';
}

module.exports = {
  DAY_MS, DAY_RE, WEEKDAYS, dayKey, todayKey, hourOf, weekdayOf, weekdayOfKey, addDays, daysBetween,
  zonedTime, startOfDay, endOfDay, lastDays, ageFrom, partOfDay
};
