// Date and text formatting. Dates are shown in the child's (family's) timezone so the parent and
// therapist always see the same day, wherever they are.
const DAY_MS = 86_400_000;

export function todayIn(tz?: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function dayKeyOf(ts: string | number | Date, tz?: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));
}

export function addDays(key: string, n: number) {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const weekdayOfKey = (key: string) => new Date(`${key}T12:00:00Z`).getUTCDay();

export function fmtDate(ts: string | number | Date | null | undefined, tz?: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('en-GB', { timeZone: tz || undefined, ...opts });
}

export function fmtTime(ts: string | number | Date | null | undefined, tz?: string) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('en-GB', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit' });
}

export function fmtDateTime(ts: string | number | Date | null | undefined, tz?: string) {
  if (!ts) return '';
  return `${fmtDate(ts, tz, { weekday: 'short', day: 'numeric', month: 'short' })}, ${fmtTime(ts, tz)}`;
}
export const dayLabel = (key: string, tz?: string) => {
  void tz;
  return new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
};

export function localInput(ts: string | number | Date) {
  const date = new Date(ts);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function relative(ts: string | number | Date | null | undefined) {
  if (!ts) return '';
  const diff = Date.now() - new Date(ts).getTime();
  const abs = Math.abs(diff);
  const fut = diff < 0;
  const f = (n: number, unit: string) => `${fut ? 'in ' : ''}${n} ${unit}${n === 1 ? '' : 's'}${fut ? '' : ' ago'}`;
  if (abs < 60_000) return 'just now';
  if (abs < 3_600_000) return f(Math.round(abs / 60_000), 'minute');
  if (abs < DAY_MS) return f(Math.round(abs / 3_600_000), 'hour');
  if (abs < 30 * DAY_MS) return f(Math.round(abs / DAY_MS), 'day');
  return fmtDate(ts, undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function greeting(tz?: string) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
export const firstName = (name = '') => name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, '').split(' ')[0] || name;
export const browserTimezone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'; } catch { return 'Asia/Kolkata'; } };
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_MIN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
