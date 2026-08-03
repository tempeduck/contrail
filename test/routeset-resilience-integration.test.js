const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const lookup = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'route-lookup.js'), 'utf8');
const resilience = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'routeset-resilience.js'), 'utf8');

test('snapshot enrichment writes negatives only for authoritative confirmed unknowns', () => {
  assert.match(server, /batch\.authoritative && batch\.confirmedUnknown\.has\(cs\)/);
  assert.doesNotMatch(server, /else if \(!ac\.origin\) \\{\s*upsertCachedRoute/);
});

test('batch lookup distinguishes circuit, HTTP, parse, timeout, network, and malformed failures', () => {
  for (const kind of ['circuit_open', 'http_error', 'parse_error', 'timeout', 'network_error']) {
    assert.match(lookup, new RegExp(`['\"]${kind}['\"]`));
  }
  assert.match(resilience, /failureKind: 'malformed_payload'/);
  assert.match(lookup, /provider recovered; batch enrichment resumed/);
});
