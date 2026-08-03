'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { distanceKm, pointInPolygon, pointInArea } = require('../src/lib/wall-geometry');

test('distanceKm returns a plausible Chicago-area distance', () => {
  const km = distanceKm({ lat: 41.9742, lon: -87.9073 }, { lat: 41.7868, lon: -88.1535 });
  assert.ok(km > 28 && km < 31);
});

test('pointInPolygon includes inside and excludes outside points', () => {
  const polygon = [{ lat: 41, lon: -89 }, { lat: 42, lon: -89 }, { lat: 42, lon: -88 }, { lat: 41, lon: -88 }];
  assert.equal(pointInPolygon({ lat: 41.5, lon: -88.5 }, polygon), true);
  assert.equal(pointInPolygon({ lat: 42.5, lon: -88.5 }, polygon), false);
});

test('pointInArea supports receiver and custom circles', () => {
  const station = { lat: 41.8, lon: -88.1 };
  assert.equal(pointInArea({ lat: 41.81, lon: -88.1 }, { type: 'receiver', radius_nm: 2 }, station), true);
  assert.equal(pointInArea({ lat: 42, lon: -88.1 }, { type: 'receiver', radius_nm: 2 }, station), false);
  assert.equal(pointInArea({ lat: 41.81, lon: -88.1 }, { type: 'circle', center: station, radius_nm: 2 }), true);
});
