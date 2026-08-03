'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('../public/wall-stability');

const ac = (hex, score) => ({ hex, selection_key: `icao:${hex}`, rank_score: score });
const stable = { minimum_slot_seconds: 20, takeover_score_delta: 25, maximum_slot_seconds: 0 };

test('holds slot order until the minimum time expires', () => {
  const s = create();
  assert.deepEqual(s.reconcile([ac('a', 60), ac('b', 50)], stable, 'one', 0).map(x => x.hex), ['a', 'b']);
  assert.deepEqual(s.reconcile([ac('b', 65), ac('a', 60)], stable, 'one', 10000).map(x => x.hex), ['a', 'b']);
  assert.deepEqual(s.reconcile([ac('b', 65), ac('a', 60)], stable, 'one', 21000).map(x => x.hex), ['b', 'a']);
});

test('allows a high-score challenger during the hold', () => {
  const s = create();
  s.reconcile([ac('a', 60), ac('b', 40)], stable, 'one', 0);
  assert.deepEqual(s.reconcile([ac('b', 90), ac('a', 60)], stable, 'one', 5000).map(x => x.hex), ['b', 'a']);
});

test('removes departed aircraft immediately and refreshes metrics', () => {
  const s = create();
  s.reconcile([{ ...ac('a', 80), gs: 100 }, ac('b', 70)], stable, 'one', 0);
  const result = s.reconcile([{ ...ac('a', 80), gs: 200 }], stable, 'one', 5000);
  assert.deepEqual(result.map(x => x.hex), ['a']);
  assert.equal(result[0].gs, 200);
});

test('maximum time forces turnover and context changes reset slots', () => {
  const s = create(), options = { minimum_slot_seconds: 20, takeover_score_delta: 100, maximum_slot_seconds: 30 };
  s.reconcile([ac('a', 90), ac('b', 10)], options, 'one', 0);
  assert.deepEqual(s.reconcile([ac('a', 90), ac('b', 10)], options, 'one', 31000).map(x => x.hex), ['b', 'a']);
  assert.deepEqual(s.reconcile([ac('a', 90), ac('b', 10)], options, 'two', 32000).map(x => x.hex), ['a', 'b']);
});

test('falls back to incoming order without server rank scores', () => {
  const s = create();
  assert.deepEqual(s.reconcile([{ hex: 'a' }, { hex: 'b' }], stable, 'one', 0).map(x => x.hex), ['a', 'b']);
});
