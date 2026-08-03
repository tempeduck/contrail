'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Recovery = require('../public/wall-recovery');

test('poll backoff is bounded and resets to the healthy cadence', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 50].map(Recovery.nextDelay),
    [2000, 4000, 8000, 15000, 30000, 60000, 60000, 60000]);
  assert.equal(Recovery.nextDelay(0), 12000);
});

test('cache envelopes are context-specific, expiring, bounded, and coordinate-free', () => {
  const input = { updated_at: '2026-07-20T20:00:00Z', station: { lat: 41.88, lon: -87.9, alt_ft: 700 },
    area: { id: 'private', name: 'Private', type: 'polygon', points: [{ lat: 1, lon: 2 }] },
    aircraft: [{ hex: 'abc123', flight: 'TEST1', lat: 41.5, lon: -88, dist_nm: 4,
      photo_url: 'http://10.0.0.1/private.jpg', context: { nearby_place: 'Near Joliet, Illinois', lat: 41.5 },
      followed: { matched: true, id: 'safe', name: 'Safe', match_value: 'secret-flight' },
      watchlist: { matched: true, category: 'civilian', tags: ['secret-tag'] }, _watchlist: { tags: ['secret'] } }],
    takeover_candidates: [{ private: true }] };
  const key = Recovery.contextKey('main', 'nearby');
  const raw = Recovery.createEnvelope(input, key, 1000);
  assert.ok(raw.length < Recovery.CACHE_MAX_BYTES);
  assert.equal(raw.includes('41.5'), false);
  assert.equal(raw.includes('secret'), false);
  assert.equal(raw.includes('10.0.0.1'), false);
  assert.equal(raw.includes('points'), false);
  assert.deepEqual(Recovery.restoreEnvelope(raw, key, 2000).data.aircraft[0], {
    hex: 'abc123', flight: 'TEST1', dist_nm: 4,
    watchlist: { matched: true, category: 'civilian' }, followed: { matched: true, id: 'safe', name: 'Safe' },
    context: { nearby_place: 'Near Joliet, Illinois' }
  });
  assert.equal(Recovery.restoreEnvelope(raw, Recovery.contextKey('other', 'nearby'), 2000), null);
  assert.equal(Recovery.restoreEnvelope(raw, key, 1000 + Recovery.CACHE_MAX_AGE_MS + 1), null);
});

test('oversized cache envelopes truncate aircraft but remain valid', () => {
  const input = { aircraft: Array.from({ length: 100 }, (_, index) => ({ hex: String(index), flight: 'X'.repeat(100) })) };
  const raw = Recovery.createEnvelope(input, 'context', 1000, 1200);
  const restored = Recovery.restoreEnvelope(raw, 'context', 1001, 10000, 1200);
  assert.equal(restored.truncated, true);
  assert.ok(restored.data.aircraft.length < 100);
});

test('automatic reload requires threshold, connectivity, opt-in, and budget', () => {
  const config = { auto_reload: true, reload_after_failures: 4 };
  assert.equal(Recovery.reloadDecision(config, 3, true, [], 1000).reload, false);
  assert.equal(Recovery.reloadDecision(config, 4, false, [], 1000).reload, false);
  const first = Recovery.reloadDecision(config, 4, true, [], 1000);
  assert.equal(first.reload, true);
  const second = Recovery.reloadDecision(config, 4, true, first.attempts, 2000);
  assert.equal(second.reload, true);
  assert.equal(Recovery.reloadDecision(config, 4, true, second.attempts, 3000).reload, false);
  assert.equal(Recovery.reloadDecision(config, 4, true, second.attempts, 1000 + Recovery.RELOAD_WINDOW_MS + 1).reload, true);
});

test('scheduler never overlaps work and coalesces requests made in flight', async () => {
  const pending = [], timers = { setTimeout(fn, delay) { pending.push({ fn, delay }); return pending.length; }, clearTimeout() {} };
  let runs = 0, release;
  const scheduler = Recovery.createScheduler(() => { runs++; return new Promise(resolve => { release = resolve; }); }, timers);
  scheduler.request();
  const first = pending.shift(); assert.equal(first.delay, 0); const executing = first.fn();
  scheduler.request(); scheduler.request(); assert.equal(runs, 1);
  release(12000); await executing;
  assert.equal(pending.length, 1); assert.equal(pending[0].delay, 0);
  scheduler.stop();
});
