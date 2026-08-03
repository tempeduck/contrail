'use strict';

const METRICS = [
  'peak_overhead',
  'aircraft_days',
  'avg_commercial',
  'avg_ga',
  'avg_military',
  'max_altitude',
  'max_speed',
];

function finiteValues(rows, key) {
  return rows
    .map(row => row?.[key])
    .filter(value => value != null && value !== '')
    .map(Number)
    .filter(Number.isFinite);
}

function sumOrNull(rows, key) {
  const values = finiteValues(rows, key);
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
}

function avgOrNull(rows, key) {
  const values = finiteValues(rows, key);
  return values.length
    ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10
    : null;
}

function maxOrNull(rows, key) {
  const values = finiteValues(rows, key);
  return values.length ? Math.max(...values) : null;
}

function coverageForRows(rows) {
  const trackedDays = rows.length;
  const richDays = rows.filter(row =>
    row?.total_seen != null || row?.commercial_count != null || row?.max_altitude != null
  ).length;
  const backfillDays = rows.filter(row => row?.source === 'rrd_backfill').length;
  const liveDays = rows.filter(row => row?.source === 'live').length;
  const partialDays = rows.filter(row => row?.partial === true).length;
  const source = backfillDays && liveDays ? 'mixed'
    : backfillDays ? 'backfill'
    : liveDays ? 'live'
    : 'unknown';
  return {
    tracked_days: trackedDays,
    rich_days: richDays,
    live_days: liveDays,
    backfill_days: backfillDays,
    partial_days: partialDays,
    source,
  };
}

function aggregateHistoryRows(rows = []) {
  return {
    peak_overhead: maxOrNull(rows, 'max_aircraft'),
    aircraft_days: sumOrNull(rows, 'total_seen'),
    avg_commercial: avgOrNull(rows, 'commercial_count'),
    avg_ga: avgOrNull(rows, 'ga_count'),
    avg_military: avgOrNull(rows, 'military_count'),
    max_altitude: maxOrNull(rows, 'max_altitude'),
    max_speed: maxOrNull(rows, 'max_speed'),
    ...coverageForRows(rows),
  };
}

function compareHistoryPeriods(current, previous) {
  const metrics = {};
  for (const key of METRICS) {
    const currentValue = current?.[key];
    const previousValue = previous?.[key];
    const available = Number.isFinite(currentValue) && Number.isFinite(previousValue);
    metrics[key] = {
      current: Number.isFinite(currentValue) ? currentValue : null,
      previous: Number.isFinite(previousValue) ? previousValue : null,
      delta: available ? Math.round((currentValue - previousValue) * 10) / 10 : null,
      percent: available && previousValue !== 0
        ? Math.round((currentValue - previousValue) / Math.abs(previousValue) * 1000) / 10
        : null,
      comparable: available,
    };
  }
  return {
    current,
    previous,
    metrics,
    comparable: ['peak_overhead', 'aircraft_days'].every(key => metrics[key].comparable),
  };
}

module.exports = {
  METRICS,
  aggregateHistoryRows,
  compareHistoryPeriods,
  coverageForRows,
};
