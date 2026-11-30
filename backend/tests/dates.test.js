const { test } = require('node:test');
const assert = require('node:assert/strict');
const d = require('../src/lib/dates');

test('dayKey uses the family timezone, not UTC', () => {
  // 20:00 UTC on 31 Jan is already 1 Feb in India (UTC+5:30)
  const instant = new Date('2026-01-31T20:00:00Z');
  assert.equal(d.dayKey(instant, 'Asia/Kolkata'), '2026-02-01');
  assert.equal(d.dayKey(instant, 'America/New_York'), '2026-01-31');
  assert.equal(d.hourOf(instant, 'Asia/Kolkata'), 1);
});

test('zonedTime converts local wall-clock time to the right instant (incl. DST)', () => {
  assert.equal(d.zonedTime('2026-02-01', '01:30', 'Asia/Kolkata').toISOString(), '2026-01-31T20:00:00.000Z');
  assert.equal(d.zonedTime('2026-07-01', '09:00', 'America/New_York').toISOString(), '2026-07-01T13:00:00.000Z');
  assert.equal(d.zonedTime('2026-01-15', '09:00', 'America/New_York').toISOString(), '2026-01-15T14:00:00.000Z');
  const start = d.startOfDay('2026-03-10', 'Asia/Kolkata');
  assert.equal(d.dayKey(start, 'Asia/Kolkata'), '2026-03-10');
  assert.equal(d.dayKey(new Date(start.getTime() - 1), 'Asia/Kolkata'), '2026-03-09');
});

test('date arithmetic and ages', () => {
  assert.equal(d.addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(d.addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(d.weekdayOfKey('2026-11-10'), 2); // Tuesday
  assert.equal(d.ageFrom('2020-03-14', new Date('2026-03-13T12:00:00Z')), 5);
  assert.equal(d.ageFrom('2020-03-14', new Date('2026-03-14T12:00:00Z')), 6);
  assert.equal(d.partOfDay(13), 'Midday');
});
