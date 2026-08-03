const test = require('node:test');
const assert = require('node:assert/strict');

const {
  assessLiveRoute,
  routeRejectionKey,
  RouteRejectionRegistry,
} = require('../src/lib/route-quality');

const route = {
  origin: 'ORD',
  destination: 'MDW',
  origin_lat: 41.9742,
  origin_lon: -87.9073,
  dest_lat: 41.7868,
  dest_lon: -87.7522,
};

test('live route assessment accepts on-path aircraft and rejects excessive detours', () => {
  assert.equal(assessLiveRoute(route, { lat: 41.88, lon: -87.83 }, 50).status, 'plausible');
  const rejected = assessLiveRoute(route, { lat: 34.05, lon: -118.24 }, 50);
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.route, null);
  assert.ok(rejected.detourKm > 1000);
});

test('live route assessment preserves routes that cannot be position-verified', () => {
  assert.equal(assessLiveRoute(route, {}, 50).status, 'unverified');
  assert.equal(assessLiveRoute({ origin: 'ORD', destination: 'MDW' }, { lat: 34, lon: -118 }, 50).status, 'unverified');
  assert.equal(assessLiveRoute(null, {}, 50).status, 'missing');
});

test('rejection keys isolate aircraft and corrected endpoints', () => {
  assert.notEqual(
    routeRejectionKey('SWA1', 'abc123', route),
    routeRejectionKey('SWA1', 'def456', route),
  );
  assert.notEqual(
    routeRejectionKey('SWA1', 'abc123', route),
    routeRejectionKey('SWA1', 'abc123', { ...route, destination: 'LAX' }),
  );
});

test('rejection registry suppresses repeats, expires, and stays bounded', () => {
  let now = 1000;
  const registry = new RouteRejectionRegistry({ ttlMs: 100, maxEntries: 2, now: () => now });
  assert.equal(registry.reject('SWA1', 'abc123', route), true);
  assert.equal(registry.reject('SWA1', 'abc123', route), false);
  now += 100;
  assert.equal(registry.reject('SWA1', 'abc123', route), true);

  registry.reject('SWA2', 'def456', route);
  registry.reject('SWA3', 'fed321', route);
  assert.equal(registry.entries.size, 2);
  assert.equal(registry.has('SWA1', 'abc123', route), false);
});
