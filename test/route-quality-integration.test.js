const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

test('Dashboard Above and Flight Wall share live route assessment', () => {
  assert.match(server, /function liveRouteForAircraft\(ac\)/);
  assert.equal((server.match(/const route = liveRouteForAircraft\(ac\);/g) || []).length, 2);
});

test('route refresh and rejection state use aircraft-specific bounded keys', () => {
  assert.match(server, /const refreshKey = `\$\{callsign\}\|\$\{String\(hex \|\| ''\)\.toLowerCase\(\)\}`/);
  assert.match(server, /_routeRejections\.reject\(callsign, ac\.hex, route\)/);
  assert.match(server, /if \(isNewRejection\)/);
});
