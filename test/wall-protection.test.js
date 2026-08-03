'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const WallProtection = require('../public/wall-protection');

const profile = { enabled: true,
  pixel_shift: { enabled: true, maximum_pixels: 4, interval_seconds: 120 },
  layout_move: { enabled: true, interval_minutes: 15 } };

test('pixel protection walks a deterministic bounded nine-position grid', () => {
  const positions = WallProtection.POSITIONS.map((_, pixelStep) => WallProtection.resolve(profile, { pixelStep, layoutStep: 0, mode: 'normal' }));
  assert.equal(new Set(positions.map(value => `${value.x},${value.y}`)).size, 9);
  assert.deepEqual(positions[0], { active: true, x: 0, y: 0, inset: 4, layout: 'balanced' });
  assert.ok(positions.every(value => Math.abs(value.x) <= 4 && Math.abs(value.y) <= 4));
  assert.deepEqual(WallProtection.resolve(profile, { pixelStep: 9, mode: 'normal' }), positions[0]);
});

test('visual protection pauses for reduced motion, settings, and blank mode', () => {
  for (const state of [{ reducedMotion: true }, { settingsOpen: true }, { mode: 'blank' }]) {
    assert.deepEqual(WallProtection.resolve(profile, { pixelStep: 4, layoutStep: 2, ...state }),
      { active: false, x: 0, y: 0, inset: 0, layout: 'balanced' });
  }
  assert.equal(WallProtection.resolve(profile, { pixelStep: 2, layoutStep: 2, mode: 'clock' }).layout, 'balanced');
});

test('master and individual controls compose without enabling movement', () => {
  assert.equal(WallProtection.resolve({ ...profile, enabled: false }, { pixelStep: 2 }).active, false);
  const value = WallProtection.resolve({ ...profile, pixel_shift: { ...profile.pixel_shift, enabled: false },
    layout_move: { ...profile.layout_move, enabled: false } }, { pixelStep: 2, layoutStep: 3 });
  assert.deepEqual(value, { active: true, x: 0, y: 0, inset: 0, layout: 'balanced' });
});
