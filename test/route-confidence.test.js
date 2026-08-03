const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeRouteSource,
  publicRouteConfidence,
} = require('../src/lib/route-confidence');

test('route sources are normalized through a closed internal allowlist', () => {
  assert.equal(normalizeRouteSource(' ROUTESET '), 'routeset');
  assert.equal(normalizeRouteSource('adsbdb'), 'adsbdb');
  assert.equal(normalizeRouteSource('AeroAPI'), 'aeroapi');
  assert.equal(normalizeRouteSource('opensky-live'), 'opensky-live');
  assert.equal(normalizeRouteSource('unexpected-provider'), null);
  assert.equal(normalizeRouteSource(null), null);
});

test('public confidence combines provenance with live assessment truthfully', () => {
  assert.deepEqual(publicRouteConfidence('opensky-live', 'plausible'), {
    route_basis: 'flight_history',
    route_confidence: 'Flight-history verified',
  });
  assert.deepEqual(publicRouteConfidence('routeset', 'plausible'), {
    route_basis: 'live_position',
    route_confidence: 'Fits live position',
  });
  assert.deepEqual(publicRouteConfidence(null, 'plausible'), {
    route_basis: 'live_position',
    route_confidence: 'Fits live position',
  });
  assert.deepEqual(publicRouteConfidence('adsbdb', 'unverified'), {
    route_basis: 'schedule',
    route_confidence: 'Scheduled route',
  });
  assert.deepEqual(publicRouteConfidence(null, 'unverified'), {
    route_basis: 'cache',
    route_confidence: 'Cached route',
  });
  assert.equal(publicRouteConfidence('routeset', 'missing'), null);
  assert.equal(publicRouteConfidence('routeset', 'rejected'), null);
});
