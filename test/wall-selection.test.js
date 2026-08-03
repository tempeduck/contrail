'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validate } = require('../src/lib/wall-settings');
const { globMatch, matchFollowed, matchesPreset, rankAircraft, selectionKey } = require('../src/lib/wall-selection');

function preset(overrides = {}) {
  return validate({ areas: [{ id: 'receiver', name: 'Receiver', type: 'receiver' }],
    presets: [{ id: 'test', name: 'Test', area_id: 'receiver', ...overrides }] }).presets[0];
}

const base = { hex: 'abc123', flight: 'UAL123', registration: 'N123AB', type: 'B738', display_category: 'commercial',
  dist_nm: 10, alt_baro: 10000, gs: 300, origin: 'KORD', destination: 'KLAX', squawk: '1200', on_ground: false,
  _watchlist: { matched: false, category: null, tags: [] } };

test('bounded callsign globs are anchored and case-insensitive', () => {
  assert.equal(globMatch('UAL123', 'ual*'), true);
  assert.equal(globMatch('XUAL123', 'ual*'), false);
  assert.equal(globMatch('UAL12A', 'UAL12?'), true);
});

test('selection keys prefer ICAO then registration and callsign', () => {
  assert.equal(selectionKey(base), 'icao:abc123');
  assert.equal(selectionKey({ registration: 'N1AB' }), 'registration:N1AB');
  assert.equal(selectionKey({ flight: 'TEST1' }), 'callsign:TEST1');
});

test('followed matching supports callsign globs and exact registration or ICAO', () => {
  const items = [
    { id: 'flight', name: 'Flight', enabled: true, match_type: 'callsign', match_value: 'UAL12*' },
    { id: 'reg', name: 'Registration', enabled: true, match_type: 'registration', match_value: 'N9ZZ' },
    { id: 'hex', name: 'Hex', enabled: true, match_type: 'icao', match_value: 'fedcba' }
  ];
  assert.equal(matchFollowed(base, items).id, 'flight');
  assert.equal(matchFollowed({ ...base, flight: null, registration: 'n9zz' }, items).id, 'reg');
  assert.equal(matchFollowed({ ...base, flight: null, registration: null, hex: 'FEDCBA' }, items).id, 'hex');
  assert.equal(matchFollowed({ ...base, flight: 'AAL1' }, items).matched, false);
  assert.equal(matchFollowed({ hex: '000001' }, [{ id: 'wild', name: 'Wildcard', enabled: true, match_type: 'callsign', match_value: '*' }]).matched, false);
});

test('followed preset modes filter and followed-first ranking promotes matches', () => {
  const followed = { ...base, hex: '000002', dist_nm: 20, followed: { matched: true, id: 'one', name: 'One' } };
  const nearby = { ...base, hex: '000001', dist_nm: 1, followed: { matched: false } };
  assert.deepEqual(rankAircraft([nearby, followed], preset({ followed_mode: 'only' })).map(x => x.hex), ['000002']);
  assert.deepEqual(rankAircraft([nearby, followed], preset({ followed_mode: 'exclude' })).map(x => x.hex), ['000001']);
  assert.equal(rankAircraft([nearby, followed], preset({ ranking: { mode: 'followed-first' } }))[0].hex, '000002');
});

test('identity, speed, squawk, and watchlist filters compose', () => {
  const p = preset({ min_speed_kt: 200, max_speed_kt: 400, airlines: { include: ['UAL'] },
    callsigns: { include: ['UAL*'] }, registrations: { include: ['N123AB'] }, aircraft_types: { include: ['B738'] },
    squawks: ['7700'], watchlist_mode: 'only', watchlist_categories: ['military'], watchlist_tags: ['vip'] });
  const matching = { ...base, squawk: '7700', _watchlist: { matched: true, category: 'military', tags: ['VIP'] } };
  assert.equal(matchesPreset(matching, p), true);
  for (const changed of [{ gs: 500 }, { flight: 'AAL123' }, { registration: 'N9ZZ' }, { type: 'A320' },
    { squawk: '1200' }, { _watchlist: { matched: false, tags: [] } }]) assert.equal(matchesPreset({ ...matching, ...changed }, p), false);
});

test('emergency-only accepts all three emergency squawks', () => {
  const p = preset({ emergency_only: true });
  for (const squawk of ['7500', '7600', '7700']) assert.equal(matchesPreset({ ...base, squawk }, p), true);
  assert.equal(matchesPreset(base, p), false);
});

test('airport direction filters remain part of selection', () => {
  const arriving = preset({ airports: ['KORD'], airport_mode: 'arriving' });
  assert.equal(matchesPreset({ ...base, destination: 'KORD' }, arriving), true);
  assert.equal(matchesPreset({ ...base, origin: 'KORD', destination: 'KLAX' }, arriving), false);
  const exclude = preset({ airports: ['KORD'], airport_mode: 'exclude' });
  assert.equal(matchesPreset({ ...base, origin: 'KMDW', destination: 'KLAX' }, exclude), true);
  assert.equal(matchesPreset({ ...base, destination: 'KORD' }, exclude), false);
});

test('every ranking policy is deterministic and bounded', () => {
  const rows = [
    { ...base, hex: '000001', flight: 'UAL1', dist_nm: 20, alt_baro: 5000, gs: 200, destination: 'KORD' },
    { ...base, hex: '000002', flight: 'UAL2', dist_nm: 5, alt_baro: 15000, gs: 500, origin: 'KORD', _watchlist: { matched: true, category: 'military', tags: [] } },
    { ...base, hex: '000003', flight: 'UAL3', dist_nm: 10, alt_baro: 10000, gs: 300, origin: null, destination: null, squawk: '7700' }
  ];
  for (const mode of ['nearest', 'lowest-altitude', 'highest-speed', 'lowest-speed', 'arriving-first', 'departing-first',
    'watchlist-first', 'followed-first', 'priority-category-first', 'route-complete-first', 'weighted']) {
    const p = preset({ airports: ['KORD'], ranking: { mode, weights: { watchlist: 80, emergency: 100, nearest: 20 } } });
    const ranked = rankAircraft(rows, p), reversed = rankAircraft([...rows].reverse(), p);
    assert.deepEqual(ranked.map(x => x.selection_key), reversed.map(x => x.selection_key), mode);
    assert.ok(ranked.every((x, i) => x.rank_score >= 0 && x.rank_score <= 100 && x.rank_position === i + 1), mode);
  }
});

test('ranking tolerates missing metrics and uses stable tie breakers', () => {
  const p = preset({ ranking: { mode: 'highest-speed' } });
  const ranked = rankAircraft([{ ...base, hex: '000002', flight: 'BBB2', gs: null }, { ...base, hex: '000001', flight: 'AAA1', gs: null }], p);
  assert.deepEqual(ranked.map(x => x.flight), ['AAA1', 'BBB2']);
  assert.ok(ranked.every(x => Number.isFinite(x.rank_score)));
});
