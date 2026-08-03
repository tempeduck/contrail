'use strict';

const { EMERGENCY_SQUAWKS, selectionKey } = require('./wall-selection');

function finite(value) { const n = Number(value); return Number.isFinite(n) ? n : null; }
function triggerRows(ac, display) {
  const takeover = display?.takeover;
  if (!takeover?.enabled) return [];
  const rules = takeover.rules || {}, rows = [];
  const add = (type, matched) => { if (matched && rules[type]?.enabled) rows.push({ type, priority: rules[type].priority }); };
  add('followed', !!ac.followed?.matched);
  add('watchlist', !!ac._watchlist?.matched);
  add('emergency', EMERGENCY_SQUAWKS.has(String(ac.squawk || '').trim()));
  const proximity = rules.proximity || {}, distance = finite(ac.dist_nm), altitude = finite(ac.alt_baro);
  const distanceMatch = !proximity.maximum_distance_nm || (distance != null && distance <= proximity.maximum_distance_nm);
  const altitudeMatch = !proximity.maximum_altitude_ft || (altitude != null && altitude <= proximity.maximum_altitude_ft);
  add('proximity', distanceMatch && altitudeMatch);
  add('priority_category', (rules.priority_category?.categories || []).includes(ac.display_category));
  return rows.sort((a, b) => b.priority - a.priority || a.type.localeCompare(b.type));
}

function candidates(aircraft, display) {
  return (aircraft || []).map(ac => ({ aircraft: ac, triggers: triggerRows(ac, display) })).filter(x => x.triggers.length)
    .sort((a, b) => b.triggers[0].priority - a.triggers[0].priority || selectionKey(a.aircraft).localeCompare(selectionKey(b.aircraft)));
}

module.exports = { triggerRows, candidates };
