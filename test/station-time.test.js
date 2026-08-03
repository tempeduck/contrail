const test = require('node:test');
const assert = require('node:assert/strict');
const time = require('../src/lib/station-time');

test('station dates remain Chicago dates after UTC midnight', () => {
  assert.equal(time.dateKey(Date.parse('2026-08-02T04:30:00Z')), '2026-08-01');
  assert.equal(time.hourAt(Date.parse('2026-08-02T04:30:00Z')), 23);
});

test('Chicago day bounds account for daylight-saving transitions', () => {
  const spring = time.dayBounds('2026-03-08');
  const fall = time.dayBounds('2026-11-01');
  assert.equal((spring.end - spring.start) / 3600000, 23);
  assert.equal((fall.end - fall.start) / 3600000, 25);
  assert.equal(new Date(time.startOfDay('2026-08-01')).toISOString(), '2026-08-01T05:00:00.000Z');
});

test('station date arithmetic crosses month and year boundaries', () => {
  assert.equal(time.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(time.addDays('2026-01-01', -1), '2025-12-31');
});
