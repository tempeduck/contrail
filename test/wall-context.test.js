'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { routeContext, remainingContext, nearestPlace, aircraftContext } = require('../src/lib/wall-context');

const places = { cells: {
  '41,-88': [[41.525, -88.0817, 'Joliet', 'Illinois', 'US', 150362]],
  '41,-87': [[41.8781, -87.6298, 'Chicago', 'Illinois', 'US', 2746388]]
} };

test('route context uses only complete routes and configured anchor airports', () => {
  const preset = { airports: ['ORD'] };
  assert.equal(routeContext({ origin: 'PHX', destination: 'ORD' }, preset), 'arriving');
  assert.equal(routeContext({ origin: 'KPHX', destination: 'KORD' }, preset), 'arriving');
  assert.equal(routeContext({ origin: 'ORD', destination: 'PHX' }, preset), 'departing');
  assert.equal(routeContext({ origin: 'PHX', destination: 'MDW' }, preset), 'passing');
  assert.equal(routeContext({ origin: 'PHX' }, preset), null);
  assert.equal(routeContext({ origin: 'PHX', destination: 'ORD' }, { airports: [] }), null);
});

test('remaining estimates require destination distance and at least 60 knots', () => {
  const value = remainingContext({ dest_dist_km: 370.4, gs: 240 }, Date.parse('2026-07-20T20:00:00Z'));
  assert.deepEqual(value, { remaining_distance_km: 370, estimated_minutes_remaining: 50,
    estimated_arrival_at: '2026-07-20T20:50:00.000Z', estimate_source: 'current-ground-speed' });
  assert.equal(remainingContext({ dest_dist_km: 10, gs: 59 }), null);
  assert.equal(remainingContext({ gs: 240 }), null);
});

test('nearest place uses the offline grid and conservative maximum distance', () => {
  const near = nearestPlace(41.53, -88.09, { dataset: places, maxDistanceKm: 40 });
  assert.equal(near.label, 'Near Joliet, Illinois');
  assert.ok(near.distance_km < 2);
  assert.equal(nearestPlace(40.5, -89.5, { dataset: places, maxDistanceKm: 20 }), null);
});

test('aircraft context omits unsupported values cleanly', () => {
  const context = aircraftContext({ origin: 'PHX', destination: 'ORD', dest_dist_km: 100, gs: 200,
    lat: 41.53, lon: -88.09 }, { airports: ['ORD'] }, { dataset: places, now: Date.parse('2026-07-20T20:00:00Z') });
  assert.equal(context.route_context, 'arriving');
  assert.equal(context.nearby_place, 'Near Joliet, Illinois');
  assert.equal(context.estimate_source, 'current-ground-speed');
  assert.equal(aircraftContext({}, {}, { dataset: places }), null);
});
