'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const wall = fs.readFileSync(path.join(__dirname, '../public/wall.html'), 'utf8');
const admin = fs.readFileSync(path.join(__dirname, '../src/views/wall-admin.html'), 'utf8');
const script = html => html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));

test('wall and display-profile editor browser scripts parse', () => {
  assert.doesNotThrow(() => new Function(script(wall)));
  assert.doesNotThrow(() => new Function(script(admin)));
});

test('wall exposes every responsive display layout', () => {
  for (const layout of ['default', 'technical', 'compact', 'hero', 'arrivals', 'text-only']) {
    assert.match(wall, new RegExp(`data-layout="${layout}"|layout==='${layout}'|['"]${layout}['"]`));
    assert.match(admin, new RegExp(`['"]${layout}['"]`));
  }
  assert.match(wall, /id="display-profile"/);
  assert.match(wall, /id="selection-summary"/);
  assert.match(wall, /Aircraft preset and area/);
  assert.match(wall, /areaTypeLabel/);
  assert.match(wall, /\/admin\/settings#areas/);
  assert.match(wall, /\/admin\/settings#flight-wall/);
  assert.match(wall, /syncSelectionUrl/);
  assert.match(wall, /savedSelectionChanged/);
  assert.match(wall, /writeOverrideForm/);
  assert.match(wall, /wall-stability\.js/);
  assert.match(wall, /wall-takeover\.js/);
  assert.match(wall, /wall-schedule\.js/);
  assert.match(wall, /wall-protection\.js/);
  assert.match(wall, /wall-recovery\.js/);
  assert.match(wall, /q\.get\('display'\)/);
  assert.match(admin, /id="display-list"/);
  assert.match(admin, /\/wall\?display=/);
  for (const control of ['f-min-speed', 'f-airline-in', 'f-callsign-in', 'f-registration-in', 'f-aircraft-type-in', 'f-squawks', 'f-watch-mode', 'f-ranking', 'f-min-slot', 'f-takeover', 'f-max-slot']) {
    assert.match(admin, new RegExp(control));
  }
  for (const control of ['followed-list', 'new-followed', 'f-followed-mode', 'f-takeover-enabled', 'f-takeover-display', 'f-resume-mode', 'f-proximity-distance', 'f-proximity-altitude']) assert.match(admin, new RegExp(control));
  for (const control of ['f-schedule-enabled', 'f-schedule-timezone', 'f-add-window', 'f-outside-mode', 'f-outside-brightness', 'f-schedule-takeovers', 'f-night-enabled', 'f-night-start', 'f-night-end', 'f-night-theme', 'f-night-brightness', 'f-schedule-summary']) assert.match(admin, new RegExp(control));
  for (const control of ['f-protection-enabled', 'f-pixel-shift-enabled', 'f-pixel-shift-distance', 'f-pixel-shift-interval', 'f-layout-move-enabled', 'f-layout-move-interval']) assert.match(admin, new RegExp(control));
  for (const control of ['f-session-cache', 'f-auto-reload', 'f-reload-failures']) assert.match(admin, new RegExp(control));
  assert.match(wall, /Awaiting local coverage/);
  assert.match(wall, /takeover_candidates/);
  assert.match(wall, /document\.body\.dataset\.cardCount=String\(slice\.length\)/);
});

test('recovery uses one scheduler, bounded session data, and opt-in diagnostics', () => {
  assert.match(wall, /WallRecovery\.createScheduler\(pollCycle\)/);
  assert.doesNotMatch(wall, /setInterval\(poll/);
  assert.match(wall, /WallRecovery\.createEnvelope/);
  assert.match(wall, /WallRecovery\.restoreEnvelope/);
  assert.match(wall, /WallRecovery\.reloadDecision/);
  assert.match(wall, /query\.get\('debug'\)==='1'/);
  assert.match(wall, /id="diagnostics"/);
});

test('visual protection and local context are opt-in presentation features', () => {
  assert.match(wall, /WallProtection\.resolve/);
  assert.match(wall, /prefers-reduced-motion/);
  assert.match(wall, /Approx\. remaining/);
  assert.match(wall, /Approx\. arrival/);
  for (const field of ['route_context', 'remaining', 'nearby_place']) assert.match(admin, new RegExp(field));
});

test('schedule presentation composes with takeovers, rotations, and settings access', () => {
  assert.match(admin, /WallSchedule\.resolve/);
  assert.match(admin, /x\.schedule=\{/);
  assert.match(admin, /x\.night=\{/);
  assert.match(wall, /scheduleBypass/);
  assert.match(wall, /function takeoverVisible/);
  assert.match(wall, /scheduleState\.render_takeover/);
  assert.match(wall, /!scheduleState\.rotate/);
  assert.match(wall, /id="schedule-settings"/);
  assert.match(wall, /data-schedule-mode="clock"/);
  assert.match(wall, /data-schedule-mode="blank"/);
  assert.match(wall, /document\.visibilityState==='visible'.*refreshSchedule\(\)/);
});

test('display profiles apply before explicit URL overrides', () => {
  const load = script(wall).slice(script(wall).indexOf('async function loadPresets'), script(wall).indexOf('function updateClock'));
  assert.ok(load.indexOf('applyDisplayProfile(activeDisplay,false)') < load.indexOf('config=applyQueryOverrides(config)'));
  assert.ok(load.indexOf('applySavedPreset(savedPresets.find') < load.indexOf('config=applyQueryOverrides(config)'));
});
