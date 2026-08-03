const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const dashboard = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

test('history uses the trustworthy overview endpoint', () => {
  assert.match(dashboard, /fetch\('\/api\/stats\/history\?days=90&months=24'\)/);
});

test('history exposes tab and chart controls to assistive technology', () => {
  assert.match(dashboard, /id="hist-tabs" role="tablist"/);
  assert.match(dashboard, /role="tab" aria-selected="true"/);
  assert.match(dashboard, /class="history-point-control[^`]*tabindex="/);
  assert.match(dashboard, /function histPointKey\(/);
});

test('history renders an animated line and area trend instead of time-series bars', () => {
  assert.match(dashboard, /class="history-area"/);
  assert.match(dashboard, /class="history-line" pathLength="1"/);
  assert.doesNotMatch(dashboard, /class="history-bar/);
  assert.match(dashboard, /prefers-reduced-motion: reduce/);
});

test('history presents comparisons, coverage, and corrected period labels', () => {
  assert.match(dashboard, /id="hist-summary"/);
  assert.match(dashboard, /historyCoverageBadges/);
  assert.match(dashboard, /Aircraft-days/);
  assert.match(dashboard, /Avg concurrent mix/);
  assert.match(dashboard, /id="hist-metric"/);
});

test('daily history sorting uses semantic buttons and exposes mobile scroll guidance', () => {
  assert.match(dashboard, /scope="col" aria-sort="/);
  assert.match(dashboard, /data-sort-index=/);
  assert.match(dashboard, /class="ht-scroll-cue"/);
  assert.match(dashboard, /Daily history, horizontally scrollable/);
});

test('records explain rolling and partial scopes with selected tab state', () => {
  assert.match(dashboard, /id="rec-tabs" role="tablist"/);
  assert.match(dashboard, /id="records-scope"/);
  assert.match(dashboard, /Most recent 7 completed UTC days/);
  assert.match(dashboard, /Partial UTC day/);
});
