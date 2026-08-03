'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '../src/views/settings.html'), 'utf8');

test('settings helper is declared before its first use', () => {
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const declaration = script.indexOf("const $ = id => document.getElementById(id);");
  assert.ok(declaration >= 0);
  assert.ok(script.indexOf("$('wall-editor-frame')") > declaration);
});

test('unified settings page exposes every management section', () => {
  for (const section of ['dashboard', 'flight-wall', 'areas', 'notifications', 'watchlist', 'feeders', 'system']) {
    assert.match(html, new RegExp(`id="tab-${section}"`));
    assert.match(html, new RegExp(`id="btn-tab-${section}"`));
  }
  assert.match(html, /\/admin\/wall\/editor/);
  assert.match(html, /data-test-provider/);
  assert.match(html, /\/admin\/notifications\/test\//);
  assert.match(html, /data-settings-group/);
  assert.doesNotMatch(html, /id="notification-tests"/);
});
