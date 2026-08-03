'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  aggregateHistoryRows,
  compareHistoryPeriods,
  coverageForRows,
} = require('../src/lib/history-analytics');

const statsDbSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'db', 'stats.js'), 'utf8');
const serverSource = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

test('history aggregation preserves unknown legacy values', () => {
  const aggregate = aggregateHistoryRows([
    { date: '2025-01-01', max_aircraft: 20, total_seen: null, source: 'rrd_backfill' },
    { date: '2025-01-02', max_aircraft: 25, total_seen: null, source: 'rrd_backfill' },
  ]);
  assert.equal(aggregate.peak_overhead, 25);
  assert.equal(aggregate.aircraft_days, null);
  assert.equal(aggregate.avg_commercial, null);
  assert.equal(aggregate.max_altitude, null);
  assert.equal(aggregate.source, 'backfill');
});

test('history aggregation labels aircraft-days and averages concurrent mix', () => {
  const aggregate = aggregateHistoryRows([
    { total_seen: 100, commercial_count: 8, ga_count: 4, military_count: 1, source: 'live' },
    { total_seen: 120, commercial_count: 12, ga_count: 6, military_count: 0, source: 'live', partial: true },
  ]);
  assert.equal(aggregate.aircraft_days, 220);
  assert.equal(aggregate.avg_commercial, 10);
  assert.equal(aggregate.avg_ga, 5);
  assert.equal(aggregate.avg_military, 0.5);
  assert.equal(aggregate.partial_days, 1);
});

test('coverage distinguishes mixed live and backfilled periods', () => {
  assert.deepEqual(coverageForRows([
    { source: 'live', total_seen: 10 },
    { source: 'rrd_backfill', total_seen: null },
  ]), {
    tracked_days: 2,
    rich_days: 1,
    live_days: 1,
    backfill_days: 1,
    partial_days: 0,
    source: 'mixed',
  });
});

test('period comparisons omit percentages when prior data is zero or unknown', () => {
  const comparison = compareHistoryPeriods(
    { peak_overhead: 30, aircraft_days: 200, avg_commercial: null },
    { peak_overhead: 20, aircraft_days: 0, avg_commercial: null },
  );
  assert.equal(comparison.metrics.peak_overhead.delta, 10);
  assert.equal(comparison.metrics.peak_overhead.percent, 50);
  assert.equal(comparison.metrics.aircraft_days.percent, null);
  assert.equal(comparison.metrics.avg_commercial.comparable, false);
});

test('monthly and yearly SQL do not coerce missing history to zero', () => {
  assert.doesNotMatch(statsDbSource, /SUM\(COALESCE\(total_seen,0\)\)/);
  assert.doesNotMatch(statsDbSource, /MAX\(COALESCE\(max_altitude,0\)\)/);
  assert.match(statsDbSource, /ROUND\(AVG\(commercial_count\),1\)/);
  assert.match(statsDbSource, /SUM\(total_seen\)\s+AS aircraft_days/);
});

test('history endpoint includes partial live rows and bounded comparison windows', () => {
  assert.match(serverSource, /app\.get\('\/api\/stats\/history'/);
  assert.match(serverSource, /partial: true/);
  assert.match(serverSource, /previous_comparable: priorDayPartial/);
  assert.match(serverSource, /compareHistoryPeriods\(currentMonthAggregate, previousMonthAggregate\)/);
  assert.match(serverSource, /compareHistoryPeriods\(currentYearAggregate, previousYearAggregate\)/);
});
