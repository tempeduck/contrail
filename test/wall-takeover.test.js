'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('../public/wall-takeover');

const config = { enabled: true, rules: {
  followed: { enabled: true, duration_seconds: 30, cooldown_seconds: 60 },
  emergency: { enabled: true, duration_seconds: 60, cooldown_seconds: 120 },
  proximity: { enabled: true, duration_seconds: 15, cooldown_seconds: 0 }
} };
const candidate = (hex, type, priority, metric = 1) => ({ aircraft: { hex, selection_key: `icao:${hex}`, gs: metric }, triggers: [{ type, priority }] });

test('starts the highest priority deterministic candidate and refreshes metrics', () => {
  const state = create();
  let result = state.reconcile([candidate('000002', 'followed', 80), candidate('000001', 'emergency', 100)], config, 'one', 0);
  assert.equal(result.active.aircraft.hex, '000001');
  result = state.reconcile([candidate('000001', 'emergency', 100, 9)], config, 'one', 1000);
  assert.equal(result.active.aircraft.gs, 9);
  assert.equal(result.active.started_at, 0);
});

test('higher priority preempts while equal priority waits', () => {
  const state = create();
  state.reconcile([candidate('000001', 'followed', 80)], config, 'one', 0);
  assert.equal(state.reconcile([candidate('000001', 'followed', 80), candidate('000002', 'followed', 80)], config, 'one', 1000).active.aircraft.hex, '000001');
  const result = state.reconcile([candidate('000001', 'followed', 80), candidate('000003', 'emergency', 100)], config, 'one', 2000);
  assert.equal(result.transition, 'preempted');
  assert.equal(result.active.aircraft.hex, '000003');
});

test('departure ends immediately and cooldown suppresses the same event', () => {
  const state = create();
  state.reconcile([candidate('000001', 'followed', 80)], config, 'one', 0);
  assert.equal(state.reconcile([], config, 'one', 1000).state, 'cooldown');
  assert.equal(state.reconcile([candidate('000001', 'followed', 80)], config, 'one', 2000).active, null);
  assert.equal(state.reconcile([candidate('000001', 'followed', 80)], config, 'one', 61001).active.aircraft.hex, '000001');
});

test('duration expires without extending and context reset clears cooldown', () => {
  const state = create();
  state.reconcile([candidate('000001', 'proximity', 60)], config, 'one', 0);
  state.reconcile([candidate('000001', 'proximity', 60, 5)], config, 'one', 10000);
  const expired = state.reconcile([candidate('000001', 'proximity', 60)], config, 'one', 15000);
  assert.equal(expired.transition, 'expired');
  assert.equal(expired.active.aircraft.hex, '000001');
  assert.equal(state.reconcile([], config, 'one', 16000).active, null);
  assert.equal(state.reconcile([candidate('000001', 'followed', 80)], config, 'two', 17000).active.aircraft.hex, '000001');
});

test('disabled takeovers never activate', () => {
  assert.equal(create().reconcile([candidate('000001', 'emergency', 100)], { ...config, enabled: false }, 'one', 0).active, null);
});
