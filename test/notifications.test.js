'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { PROVIDERS, missingProviderSettings, buildTestInfo, homeAssistantStatusError } = require('../src/lib/notifications');

test('notification test providers are explicitly allowlisted', () => {
  assert.deepEqual(Object.keys(PROVIDERS), ['discord', 'telegram', 'ha', 'ntfy', 'pushover']);
  assert.throws(() => missingProviderSettings('email', () => 'set'), /unknown notification provider/);
});

test('notification provider readiness requires every saved field', () => {
  const configured = new Map([
    ['notify_telegram_bot_token', 'stored'],
    ['notify_telegram_chat_id', '12345'],
  ]);
  assert.deepEqual(missingProviderSettings('telegram', key => configured.get(key)), []);
  configured.delete('notify_telegram_chat_id');
  assert.deepEqual(missingProviderSettings('telegram', key => configured.get(key)), ['notify_telegram_chat_id']);
});

test('notification test payload contains no live location or aircraft data', () => {
  const info = buildTestInfo();
  assert.equal(info.isTest, true);
  assert.equal(info.latitude, null);
  assert.equal(info.longitude, null);
  assert.equal(info.photoUrl, null);
  assert.equal(info.link, null);
  assert.match(info.flight, /TEST/);
});

test('Home Assistant authentication failures receive a specific safe code', () => {
  for (const status of [401, 403]) {
    const error = homeAssistantStatusError(status);
    assert.equal(error.code, 'HA_AUTH');
    assert.equal(error.status, 502);
    assert.doesNotMatch(error.message, /token=/i);
  }
  assert.equal(homeAssistantStatusError(500).code, 'HA_HTTP');
});
