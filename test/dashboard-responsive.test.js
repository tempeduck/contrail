const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'v1-dashboard.css'), 'utf8');

test('mobile status strip uses fluid bounded columns and shrinkable card content', () => {
  assert.match(css, /#stats-strip\s*{[^}]*box-sizing:\s*border-box;[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.stat-card\s*{[^}]*grid-template-columns:\s*22px minmax\(0,\s*1fr\)/s);
  assert.match(css, /\.stat-card > \*\s*{[^}]*min-width:\s*0/s);
  assert.match(css, /\.receiver-health \.stat-value\s*{[^}]*font-size:\s*clamp\(14px,\s*4\.2vw,\s*18px\)/s);
  assert.match(css, /@media \(max-width:\s*430px\)\s*{[^}]*#stats-strip\s*{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.stat-card:nth-child\(2\),\s*body\.v1-dashboard \.receiver-health\s*{[^}]*border-right:\s*0/s);
  assert.match(css, /\.stat-card:nth-child\(4\)\s*{[^}]*border-right:\s*1px solid var\(--v1-line\)/s);
});
