'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolve } = require('../public/wall-schedule');

function profile(overrides = {}) {
  return {
    theme: 'dark',
    schedule: { enabled: true, timezone: 'America/Chicago', windows: [
      { id: 'weekday', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '06:30', end: '23:00' }
    ], outside_mode: 'dim', outside_brightness_percent: 25, allow_takeovers_outside_hours: false },
    night: { enabled: true, start: '21:00', end: '06:00', theme: 'midnight', brightness_percent: 55 },
    ...overrides
  };
}

test('resolves active day, active night, and inactive display states', () => {
  assert.equal(resolve(profile(), '2026-07-20T17:00:00Z', { includeNextTransition: false }).state, 'active-day');
  const night = resolve(profile(), '2026-07-21T03:00:00Z', { includeNextTransition: false });
  assert.equal(night.state, 'active-night');
  assert.equal(night.theme, 'midnight');
  assert.equal(night.brightness_percent, 55);
  const inactive = resolve(profile(), '2026-07-21T11:00:00Z', { includeNextTransition: false });
  assert.equal(inactive.state, 'inactive-dim');
  assert.equal(inactive.brightness_percent, 25);
  assert.equal(inactive.rotate, true);
});

test('attaches overnight windows to their starting day', () => {
  const overnight = profile({ schedule: { enabled: true, timezone: 'America/Chicago', windows: [
    { id: 'friday', days: ['fri'], start: '22:00', end: '02:00' }
  ], outside_mode: 'blank', outside_brightness_percent: 25, allow_takeovers_outside_hours: false } });
  assert.equal(resolve(overnight, '2026-07-18T06:30:00Z', { includeNextTransition: false }).active, true);
  assert.equal(resolve(overnight, '2026-07-18T07:00:00Z', { includeNextTransition: false }).active, false);
});

test('suppresses or permits takeovers outside active hours', () => {
  const base = profile();
  assert.equal(resolve(base, '2026-07-19T18:00:00Z', { takeover: true, includeNextTransition: false }).render_takeover, false);
  const allowed = { ...base, schedule: { ...base.schedule, allow_takeovers_outside_hours: true } };
  assert.equal(resolve(allowed, '2026-07-19T18:00:00Z', { takeover: true, includeNextTransition: false }).render_takeover, true);
});

test('clock and blank modes pause rotation while allowed takeovers may render', () => {
  const clock = profile({ schedule: { enabled: true, timezone: 'America/Chicago', windows: [],
    outside_mode: 'clock', outside_brightness_percent: 25, allow_takeovers_outside_hours: false } });
  const clockState = resolve(clock, '2026-07-19T18:00:00Z', { includeNextTransition: false });
  assert.equal(clockState.state, 'inactive-clock');
  assert.equal(clockState.render_normal, false);
  assert.equal(clockState.rotate, false);

  const blank = { ...clock, schedule: { ...clock.schedule, outside_mode: 'blank', allow_takeovers_outside_hours: true } };
  const takeover = resolve(blank, '2026-07-19T18:00:00Z', { takeover: true, includeNextTransition: false });
  assert.equal(takeover.state, 'inactive-blank');
  assert.equal(takeover.render_takeover, true);
  assert.equal(takeover.rotate, false);
});

test('handles spring-forward and fall-back DST boundaries in wall time', () => {
  const sunday = profile({ schedule: { enabled: true, timezone: 'America/Chicago', windows: [
    { id: 'dst', days: ['sun'], start: '01:30', end: '03:30' }
  ], outside_mode: 'clock', outside_brightness_percent: 25, allow_takeovers_outside_hours: false }, night: { enabled: false, start: '21:00', end: '06:00', theme: 'midnight', brightness_percent: 55 } });
  assert.equal(resolve(sunday, '2026-03-08T07:45:00Z', { includeNextTransition: false }).active, true);
  assert.equal(resolve(sunday, '2026-03-08T08:15:00Z', { includeNextTransition: false }).active, true);
  assert.equal(resolve(sunday, '2026-03-08T08:30:00Z', { includeNextTransition: false }).active, false);

  const fallback = { ...sunday, schedule: { ...sunday.schedule, windows: [
    { id: 'fallback', days: ['sun'], start: '01:00', end: '02:00' }
  ] } };
  assert.equal(resolve(fallback, '2026-11-01T06:30:00Z', { includeNextTransition: false }).active, true);
  assert.equal(resolve(fallback, '2026-11-01T07:30:00Z', { includeNextTransition: false }).active, true);
});

test('returns the next presentation transition and supports bypass', () => {
  const result = resolve(profile(), '2026-07-20T10:00:15Z');
  assert.equal(result.state, 'inactive-dim');
  assert.equal(result.next_transition_at, '2026-07-20T11:00:00.000Z');
  const bypassed = resolve(profile(), '2026-07-20T10:00:15Z', { bypass: true });
  assert.equal(bypassed.state, 'active-day');
  assert.equal(bypassed.next_transition_at, null);
});
