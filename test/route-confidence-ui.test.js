const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const dashboard = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const dashboardCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'v1-dashboard.css'), 'utf8');
const wall = fs.readFileSync(path.join(__dirname, '..', 'public', 'wall.html'), 'utf8');
const wallCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'v1-wall.css'), 'utf8');
const wallAdmin = fs.readFileSync(path.join(__dirname, '..', 'src', 'views', 'wall-admin.html'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
const {
  DEFAULT_DISPLAY,
  DISPLAY_FIELDS,
  validate,
} = require('../src/lib/wall-settings');

test('Selected Aircraft renders accessible confidence and preserves fallback state', () => {
  assert.match(dashboard, /route_basis: ac\.route_basis \|\| null/);
  assert.match(dashboard, /route_confidence: ac\.route_confidence \|\| null/);
  assert.match(dashboard, /class="route-confidence-badge" aria-label="Route confidence:/);
  assert.match(dashboard, /safeText\(route\.route_confidence\)/);
  assert.match(dashboardCss, /\.route-confidence-badge\s*{/);
  assert.match(dashboardCss, /\.selected-copy\s*{[^}]*min-width:\s*0;[^}]*flex:\s*1 1 auto;/s);
});

test('Wall confidence is allowlisted and editor-visible but remains default-off', () => {
  assert.ok(DISPLAY_FIELDS.includes('route_confidence'));
  assert.ok(!DEFAULT_DISPLAY.fields.includes('route_confidence'));
  assert.match(wallAdmin, /'nearby_place','route_confidence'/);

  const config = validate({
    version: 5,
    followed_flights: [],
    areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver', radius_nm: 25, enabled: true }],
    presets: [{
      id: 'overhead', name: 'Overhead', enabled: true, area_id: 'receiver',
      categories: ['commercial'], count: 3,
    }],
    displays: [{
      ...DEFAULT_DISPLAY,
      fields: [...DEFAULT_DISPLAY.fields, 'route_confidence'],
    }],
  });
  assert.ok(config.displays[0].fields.includes('route_confidence'));
});

test('Wall renders escaped confidence only when the optional field has data', () => {
  assert.match(wall, /const confidenceItem=show\('route_confidence'\)&&ac\.route_confidence/);
  assert.match(wall, /<label>Route confidence<\/label><strong>\$\{esc\(ac\.route_confidence\)\}<\/strong>/);
  assert.match(wall, /flight-context\$\{confidenceOnly\?' confidence-only':''\}/);
  assert.match(wallCss, /\.flight-context\.confidence-only\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.doesNotMatch(wall, /route_source/);
});

test('confidence UI advances the offline shell', () => {
  assert.match(serviceWorker, /const CACHE = 'radar-dash-v23'/);
});
