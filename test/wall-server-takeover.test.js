'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { triggerRows, candidates } = require('../src/lib/wall-takeover');

const display = { takeover: { enabled: true, rules: {
  followed: { enabled: true, priority: 80 }, watchlist: { enabled: true, priority: 70 }, emergency: { enabled: true, priority: 100 },
  proximity: { enabled: true, priority: 60, maximum_distance_nm: 2, maximum_altitude_ft: 3000 },
  priority_category: { enabled: true, priority: 65, categories: ['military'] }
} } };

test('server takeover rules compose without exposing configuration', () => {
  const ac = { hex: 'abc123', squawk: '7700', dist_nm: 1, alt_baro: 2000, display_category: 'military',
    followed: { matched: true }, _watchlist: { matched: true, tags: ['private'] } };
  assert.deepEqual(triggerRows(ac, display).map(x => x.type), ['emergency', 'followed', 'watchlist', 'priority_category', 'proximity']);
});

test('takeover candidates use stable priority ordering', () => {
  const result = candidates([
    { hex: '000002', squawk: '7700', dist_nm: 20, alt_baro: 10000, display_category: 'commercial' },
    { hex: '000001', dist_nm: 1, alt_baro: 1000, display_category: 'commercial' }
  ], display);
  assert.deepEqual(result.map(x => x.aircraft.hex), ['000002', '000001']);
});
