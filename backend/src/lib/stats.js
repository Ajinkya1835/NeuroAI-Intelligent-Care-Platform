// Small numeric helpers shared by the analytics services.
const avg = (values) => {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const round1 = (n) => (n === null || n === undefined || Number.isNaN(n) ? null : Math.round(n * 10) / 10);
const round0 = (n) => (n === null || n === undefined || Number.isNaN(n) ? null : Math.round(n));
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

/** [{ name, count }] sorted by count, ignoring empty values. */
function counts(items) {
  const map = new Map();
  items.filter((i) => i !== null && i !== undefined && i !== '').forEach((i) => map.set(i, (map.get(i) || 0) + 1));
  return [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([name, count]) => ({ name, count }));
}

function median(values) {
  const v = values.filter((x) => typeof x === 'number').sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

module.exports = { avg, round1, round0, pct, counts, median };
