'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dashboard = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

test('native Radar and Overhead rows share aircraft selection state', () => {
  assert.match(dashboard, /marker\.on\('click', \(\) => \{/);
  assert.match(dashboard, /selectAircraft\(ac\.hex, ac\.flight \|\| ''\)/);
  assert.match(dashboard, /function wireAboveSelection\(grid\)/);
  assert.match(dashboard, /role="button" tabindex="0"/);
  assert.match(dashboard, /function syncSelectedAircraftUi\(\)/);
  assert.match(dashboard, /markerEl\.classList\.toggle\('selected', selected\)/);
  assert.match(dashboard, /card\.classList\.toggle\('selected', selected\)/);
});

test('selection supports mobile reveal and close focus restoration', () => {
  assert.match(dashboard, /scrollIntoView\(\{/);
  assert.match(dashboard, /prefers-reduced-motion: reduce/);
  assert.match(dashboard, /function clearSelectedAircraft\(restoreFocus = true\)/);
  assert.match(dashboard, /target\?\.focus\(\)/);
  assert.match(dashboard, /target\.getBoundingClientRect\(\)\.top \+ window\.scrollY - 74/);
  assert.match(dashboard, /iconSize: \[44, 44\]/);
  assert.match(dashboard, /iconAnchor: \[22, 22\]/);
});

test('selected details expose semantic controls and explicit live states', () => {
  assert.match(dashboard, /id="selected-status" aria-live="polite"/);
  assert.match(dashboard, /id="selected-route-action"/);
  assert.match(dashboard, /type="button"/);
  assert.match(dashboard, /Signal lost · showing last known/);
  assert.match(dashboard, /No trajectory profile is available for this aircraft/);
  assert.match(dashboard, /toFixed\(1\)} nm/);
  assert.doesNotMatch(dashboard, /dist_nm \* 1\.15078/);
});
