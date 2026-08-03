#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const stationTime = require('../src/lib/station-time');

const apply = process.argv.includes('--apply');
const rrdArg = process.argv.find(a => a.startsWith('--rrd='));
const rrdPath = rrdArg ? rrdArg.slice(6) : null;
const dbPath = path.join(__dirname, '../data/stats.db');
const db = new Database(dbPath);

const snap = db.prepare('SELECT MIN(captured_at) AS first, MAX(captured_at) AS last, COUNT(*) AS count FROM aircraft_snapshots').get();
const today = stationTime.dateKey();
const firstKey = snap.first ? stationTime.dateKey(snap.first) : null;
const firstComplete = firstKey ? stationTime.addDays(firstKey, 1) : null;
const yesterday = stationTime.previousDay();
const completeDates = [];
for (let d = firstComplete; d && d <= yesterday; d = stationTime.addDays(d, 1)) completeDates.push(d);

const rrdByDate = new Map();
if (rrdPath && fs.existsSync(rrdPath)) {
  for (const line of fs.readFileSync(rrdPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(\d+):\s+([^\s]+)/);
    if (!m || /nan/i.test(m[2])) continue;
    const value = Number(m[2]);
    if (!Number.isFinite(value) || value <= 0) continue;
    const key = stationTime.dateKey(Number(m[1]) * 1000);
    rrdByDate.set(key, Math.max(rrdByDate.get(key) || 0, Math.round(value)));
  }
}

const futureRows = db.prepare('SELECT date FROM daily_stats WHERE date > ?').all(today).map(r => r.date);
const recordChanges = db.prepare('SELECT record_key, achieved_at, achieved_date FROM records WHERE achieved_at IS NOT NULL').all()
  .filter(r => stationTime.dateKey(r.achieved_at) !== r.achieved_date);

console.log(JSON.stringify({
  mode: apply ? 'apply' : 'dry-run', timezone: stationTime.TIME_ZONE,
  snapshots: snap.count, first_snapshot_date: firstKey, complete_dates: completeDates,
  current_date: today, future_rows_to_remove: futureRows,
  record_dates_to_update: recordChanges.length, rrd_days: rrdByDate.size,
}, null, 2));

if (!apply) { db.close(); process.exit(0); }

const migrate = db.transaction(() => {
  const deleteDate = db.prepare('DELETE FROM daily_stats WHERE date = ?');
  for (const date of [...completeDates, today, ...futureRows]) deleteDate.run(date);

  const updateRecord = db.prepare('UPDATE records SET achieved_date = ?, detail = ? WHERE record_key = ?');
  for (const r of recordChanges) {
    const key = stationTime.dateKey(r.achieved_at);
    const current = db.prepare('SELECT detail FROM records WHERE record_key = ?').get(r.record_key);
    const detail = current?.detail
      ? current.detail.replace(/\b(on|seen) \d{4}-\d{2}-\d{2}\b/, `$1 ${key}`)
      : current?.detail;
    updateRecord.run(key, detail || null, r.record_key);
  }

  db.prepare("DELETE FROM daily_stats WHERE source = 'rrd_backfill'").run();
  const insertRrd = db.prepare(`
    INSERT OR IGNORE INTO daily_stats (date, max_aircraft, source)
    VALUES (?, ?, 'rrd_backfill')
  `);
  for (const [date, max] of rrdByDate) {
    if (!firstKey || date < firstKey) insertRrd.run(date, max);
  }
});

migrate();
db.pragma('wal_checkpoint(TRUNCATE)');
db.close();

const { aggregateDay } = require('../src/lib/stats-engine');
for (const date of completeDates) aggregateDay(date);
console.log(`rebucket_complete=true rebuilt_live_dates=${completeDates.length} current_day_live=true`);
