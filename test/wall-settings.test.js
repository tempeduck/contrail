'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validate, publicPreset } = require('../src/lib/wall-settings');

test('validates circle and polygon areas with presets', () => {
  const result = validate({ areas: [
    { id: 'circle', name: 'Circle', type: 'circle', center: { lat: 41.8, lon: -88.1 }, radius_nm: 12 },
    { id: 'corridor', name: 'Corridor', type: 'polygon', points: [
      { lat: 41.7, lon: -88.2 }, { lat: 41.9, lon: -88.2 }, { lat: 41.8, lon: -87.9 }
    ] }
  ], presets: [{ id: 'arrivals', name: 'Arrivals', area_id: 'corridor', airport_mode: 'arriving', airports: ['ord'] }] });
  assert.equal(result.areas[1].points.length, 3);
  assert.deepEqual(result.presets[0].airports, ['ORD']);
  assert.equal(result.version, 5);
  assert.deepEqual(result.followed_flights, []);
  assert.deepEqual(result.displays[0].preset_ids, ['arrivals']);
  assert.equal(result.presets[0].ranking.mode, 'nearest');
  assert.equal(result.displays[0].stability.minimum_slot_seconds, 20);
});

test('rejects a preset that references an unknown area', () => {
  assert.throws(() => validate({ areas: [], presets: [{ id: 'bad', name: 'Bad', area_id: 'missing' }] }), /unknown area/);
});

test('rejects underspecified polygons', () => {
  assert.throws(() => validate({ areas: [{ id: 'bad', name: 'Bad', type: 'polygon', points: [{ lat: 1, lon: 2 }] }], presets: [] }), /3–100 points/);
});

test('validates responsive display profiles', () => {
  const result = validate({
    areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver', radius_nm: 20 }],
    presets: [{ id: 'nearby', name: 'Nearby', area_id: 'receiver' }],
    displays: [{ id: 'wide', name: 'Wide', preset_ids: ['nearby'], layout: 'technical', count: 5,
      fields: ['identity', 'squawk', 'not-a-field'], scale: 1.25, accent: '#ABCDEF' }]
  });
  assert.equal(result.displays[0].layout, 'technical');
  assert.deepEqual(result.displays[0].fields, ['identity', 'squawk']);
  assert.equal(result.displays[0].accent, '#abcdef');
});

test('rejects display profiles without a known preset', () => {
  assert.throws(() => validate({
    areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }],
    presets: [{ id: 'nearby', name: 'Nearby', area_id: 'receiver' }],
    displays: [{ id: 'bad', name: 'Bad', preset_ids: ['missing'] }]
  }), /known preset/);
});

test('validates selection filters, ranking, and display stability', () => {
  const result = validate({
    areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }],
    presets: [{ id: 'priority', name: 'Priority', area_id: 'receiver', min_speed_kt: 100, max_speed_kt: 500,
      airlines: { include: ['ual'], exclude: ['bad value'] }, callsigns: { include: ['UAL*'] },
      registrations: { exclude: ['n123ab'] }, aircraft_types: { include: ['b738'] }, squawks: ['7700', 'nope'],
      watchlist_mode: 'only', watchlist_categories: ['MILITARY'], watchlist_tags: ['VIP'],
      ranking: { mode: 'weighted', weights: { watchlist: 80, nearest: -25, bad: 1000 } } }],
    displays: [{ id: 'stable', name: 'Stable', preset_ids: ['priority'], stability: {
      minimum_slot_seconds: 30, takeover_score_delta: 40, maximum_slot_seconds: 120
    } }]
  });
  const preset = result.presets[0];
  assert.deepEqual(preset.airlines, { include: ['UAL'], exclude: [] });
  assert.deepEqual(preset.squawks, ['7700']);
  assert.deepEqual(preset.watchlist_tags, ['vip']);
  assert.equal(preset.ranking.weights.watchlist, 80);
  assert.equal(preset.ranking.weights.nearest, -25);
  assert.equal(result.displays[0].stability.maximum_slot_seconds, 120);
});

test('rejects inverted speed and stability ranges', () => {
  const base = { areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }] };
  assert.throws(() => validate({ ...base, presets: [{ id: 'bad', name: 'Bad', area_id: 'receiver', min_speed_kt: 500, max_speed_kt: 100 }] }), /maximum speed/);
  assert.throws(() => validate({ ...base, presets: [{ id: 'ok', name: 'OK', area_id: 'receiver' }],
    displays: [{ id: 'bad', name: 'Bad', preset_ids: ['ok'], stability: { minimum_slot_seconds: 60, maximum_slot_seconds: 30 } }] }), /maximum slot/);
});

test('public preset metadata omits private selection rules', () => {
  const full = validate({ areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }],
    presets: [{ id: 'private', name: 'Private', area_id: 'receiver', min_speed_kt: 200, watchlist_tags: ['private-tag'] }] }).presets[0];
  const safe = publicPreset(full);
  assert.deepEqual(Object.keys(safe), ['id', 'name', 'enabled', 'area_id', 'count', 'rotate_seconds', 'units', 'show_photo', 'followed_mode']);
  assert.equal(safe.area_id, 'receiver');
  assert.equal(JSON.stringify(safe).includes('private-tag'), false);
});

test('validates followed flights, followed ranking, and disabled takeover migration', () => {
  const result = validate({
    version: 3,
    followed_flights: [
      { id: 'family', name: 'Family', match_type: 'callsign', match_value: 'ual12*' },
      { id: 'airframe', name: 'Airframe', match_type: 'icao', match_value: 'ABC123' }
    ],
    areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }],
    presets: [{ id: 'followed', name: 'Followed', area_id: 'receiver', followed_mode: 'only', ranking: { mode: 'followed-first' } }],
    displays: [{ id: 'main', name: 'Main', preset_ids: ['followed'] }]
  });
  assert.equal(result.version, 5);
  assert.equal(result.followed_flights[0].match_value, 'UAL12*');
  assert.equal(result.followed_flights[1].match_value, 'abc123');
  assert.equal(result.presets[0].followed_mode, 'only');
  assert.equal(result.presets[0].ranking.mode, 'followed-first');
  assert.equal(result.displays[0].takeover.enabled, false);
});

test('migrates version-4 displays to disabled Phase 4 presentation defaults', () => {
  const result = validate({ version: 4,
    areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }],
    presets: [{ id: 'all', name: 'All', area_id: 'receiver' }],
    displays: [{ id: 'main', name: 'Main', preset_ids: ['all'] }]
  });
  const display = result.displays[0];
  assert.equal(result.version, 5);
  assert.equal(display.schedule.enabled, false);
  assert.deepEqual(display.schedule.windows, []);
  assert.equal(display.night.enabled, false);
  assert.equal(display.visual_protection.enabled, false);
  assert.equal(display.recovery.session_cache, true);
  assert.equal(display.recovery.auto_reload, false);
});

test('validates Phase 4 schedules, night presentation, protection, and recovery', () => {
  const result = validate({
    areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }],
    presets: [{ id: 'all', name: 'All', area_id: 'receiver' }],
    displays: [{ id: 'main', name: 'Main', preset_ids: ['all'],
      schedule: { enabled: true, timezone: 'America/Chicago', outside_mode: 'dim', outside_brightness_percent: 20,
        allow_takeovers_outside_hours: true, windows: [{ id: 'overnight', days: ['fri'], start: '22:00', end: '02:00' }] },
      night: { enabled: true, start: '21:00', end: '06:00', theme: 'high-contrast', brightness_percent: 40 },
      visual_protection: { enabled: true, pixel_shift: { enabled: true, maximum_pixels: 6, interval_seconds: 300 },
        layout_move: { enabled: true, interval_minutes: 30 } },
      recovery: { session_cache: false, auto_reload: true, reload_after_failures: 12 } }]
  });
  const display = result.displays[0];
  assert.deepEqual(display.schedule.windows[0].days, ['fri']);
  assert.equal(display.night.brightness_percent, 40);
  assert.equal(display.visual_protection.pixel_shift.maximum_pixels, 6);
  assert.equal(display.recovery.reload_after_failures, 12);
});

test('allows the optional locally derived context fields', () => {
  const result = validate({
    areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }],
    presets: [{ id: 'all', name: 'All', area_id: 'receiver' }],
    displays: [{ id: 'main', name: 'Main', preset_ids: ['all'],
      fields: ['identity', 'route_context', 'remaining', 'nearby_place'] }]
  });
  assert.deepEqual(result.displays[0].fields, ['identity', 'route_context', 'remaining', 'nearby_place']);
});

test('rejects invalid Phase 4 display configuration', () => {
  const base = { areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }], presets: [{ id: 'all', name: 'All', area_id: 'receiver' }] };
  const display = extra => [{ id: 'main', name: 'Main', preset_ids: ['all'], ...extra }];
  assert.throws(() => validate({ ...base, displays: display({ schedule: { timezone: 'Not/AZone' } }) }), /IANA timezone/);
  assert.throws(() => validate({ ...base, displays: display({ schedule: { windows: [{ id: 'bad', days: ['mon'], start: '09:00', end: '09:00' }] } }) }), /must differ/);
  assert.throws(() => validate({ ...base, displays: display({ schedule: { windows: [{ id: 'bad', days: ['funday'], start: '09:00', end: '17:00' }] } }) }), /valid days/);
  assert.throws(() => validate({ ...base, displays: display({ night: { start: '25:00' } }) }), /HH:MM/);
  assert.throws(() => validate({ ...base, displays: display({ visual_protection: { pixel_shift: { maximum_pixels: 5 } } }) }), /pixel-shift distance/);
  assert.throws(() => validate({ ...base, displays: display({ recovery: { reload_after_failures: 2 } }) }), /integer from 3 to 100/);
});

test('Phase 4B browser fixture covers all six presentation states', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/wall-phase4b.json'), 'utf8'));
  const result = validate(fixture);
  assert.deepEqual(result.displays.map(display => display.id), [
    'active-day', 'active-night', 'inactive-normal', 'inactive-dim', 'inactive-clock', 'inactive-blank'
  ]);
});

test('Phase 4C browser fixture enables protection and every local context field', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/wall-phase4c.json'), 'utf8'));
  const display = validate(fixture).displays[0];
  assert.equal(display.visual_protection.enabled, true);
  assert.equal(display.visual_protection.pixel_shift.maximum_pixels, 8);
  assert.deepEqual(display.fields.filter(field => ['route_context', 'remaining', 'nearby_place'].includes(field)),
    ['route_context', 'remaining', 'nearby_place']);
});

test('rejects invalid or duplicate followed flights', () => {
  const base = { areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }], presets: [] };
  assert.throws(() => validate({ ...base, followed_flights: [{ id: 'bad', name: 'Bad', match_type: 'icao', match_value: 'xyz' }] }), /invalid followed flight/);
  const duplicate = { id: 'one', name: 'One', match_type: 'registration', match_value: 'N1AB' };
  assert.throws(() => validate({ ...base, followed_flights: [duplicate, { ...duplicate, id: 'two' }] }), /matches must be unique/);
  assert.throws(() => validate({ ...base, followed_flights: Array.from({ length: 6 }, (_, i) => ({ id: `f-${i}`, name: `F ${i}`, match_type: 'icao', match_value: `00000${i}` })) }), /maximum of five/);
});

test('validates takeover references and proximity thresholds', () => {
  const base = { areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }], presets: [{ id: 'all', name: 'All', area_id: 'receiver' }] };
  const result = validate({ ...base, displays: [
    { id: 'main', name: 'Main', preset_ids: ['all'], takeover: { enabled: true, presentation_display_id: 'alert', resume_mode: 'restart', rules: { emergency: { enabled: true, priority: 99, duration_seconds: 45, cooldown_seconds: 600 } } } },
    { id: 'alert', name: 'Alert', preset_ids: ['all'], layout: 'hero' }
  ] });
  assert.equal(result.displays[0].takeover.presentation_display_id, 'alert');
  assert.equal(result.displays[0].takeover.resume_mode, 'restart');
  assert.equal(result.displays[0].takeover.rules.emergency.priority, 99);
  assert.throws(() => validate({ ...base, displays: [{ id: 'main', name: 'Main', preset_ids: ['all'], takeover: { presentation_display_id: 'main' } }] }), /another known display/);
  assert.throws(() => validate({ ...base, displays: [{ id: 'main', name: 'Main', preset_ids: ['all'], takeover: { rules: { proximity: { enabled: true, maximum_distance_nm: 0, maximum_altitude_ft: 0 } } } }] }), /distance or altitude/);
});
