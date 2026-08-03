const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const lookup = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'route-lookup.js'), 'utf8');
const routes = fs.readFileSync(path.join(__dirname, '..', 'src', 'db', 'routes.js'), 'utf8');

test('every positive route cache writer preserves its internal source', () => {
  assert.match(server, /upsertCachedRoute\(\{ callsign: cs,[^}]*source: 'routeset'/);
  assert.match(server, /source: 'opensky-live'[\s\S]*upsertCachedRoute\(\{ callsign, \.\.\.route \}\)/);
  for (const source of ['routeset', 'adsbdb', 'aeroapi']) {
    assert.match(lookup, new RegExp(`upsertCachedRoute\\([^\\n]+source: ['"]${source}['"]`));
  }
  assert.match(routes, /route_source, fetched_at/);
  assert.match(routes, /origin && destination \? normalizeRouteSource\(source\) : null/);
});

test('public live route APIs expose normalized confidence without route_source', () => {
  assert.match(server, /route_basis:\s+route\?\.route_basis \|\| null/);
  assert.match(server, /route_confidence:\s+route\?\.route_confidence \|\| null/);
  assert.match(server, /publicRouteConfidence\(result\.source, 'unverified'\)/);
  assert.doesNotMatch(server, /route_source:\s+route\?\.route_source/);
});
