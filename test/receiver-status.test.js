'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { radioStatus, receiverSources } = require('../src/lib/receiver-status');

test('normalizes receiver health without treating idle UAT as offline', () => {
  assert.equal(radioStatus({ status: 'green' }), 'connected');
  assert.equal(radioStatus({ status: 'amber' }), 'degraded');
  assert.equal(radioStatus({ status: 'amber' }, { idleWhenAmber: true }), 'idle');
  assert.equal(radioStatus({ status: 'red' }), 'offline');
  assert.equal(radioStatus(null, { installed: false }), 'not_installed');
});

test('builds separate 1090 and 978 receiver sources', () => {
  const sources = receiverSources({
    radio: { status: 'green', message: 'Received Mode S data recently' },
    uat_enabled: true,
    uat_radio: { status: 'amber', message: 'Connected, but no recent data seen' },
  }, {
    aircraft: [{ hex: 'abcdef' }],
    messages: 42,
  });

  assert.deepEqual(sources.modes, {
    key: 'modes',
    name: 'Mode S / ADS-B',
    band: '1090 MHz',
    installed: true,
    status: 'connected',
    message: 'Received Mode S data recently',
    map_url: '/tar1090/',
  });
  assert.equal(sources.uat.status, 'idle');
  assert.equal(sources.uat.installed, true);
  assert.equal(sources.uat.aircraft, 1);
  assert.equal(sources.uat.messages, 42);
  assert.equal(sources.uat.map_url, '/uat978/');
});

test('UAT browser integration uses only relative URLs and network-only live data', () => {
  const dashboard = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  const feeders = fs.readFileSync(path.join(__dirname, '../public/feeder/index.html'), 'utf8');
  const worker = fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8');

  assert.match(dashboard, /href="\/uat978\/"/);
  assert.match(dashboard, /id="card-uat"/);
  assert.match(feeders, /id="receiver-section"/);
  assert.match(worker, /url\.pathname\.startsWith\('\/uat978\/data\/'\)/);
  assert.doesNotMatch(`${dashboard}\n${feeders}`, /10\.10\./);
});
