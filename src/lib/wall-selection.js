'use strict';

const EMERGENCY_SQUAWKS = new Set(['7500', '7600', '7700']);
const PRIORITY_CATEGORIES = new Set(['military', 'government', 'police']);
const RANK_REASONS = new Set(['nearest', 'lowest-altitude', 'highest-speed', 'lowest-speed', 'arriving', 'departing', 'watchlist', 'followed', 'priority-category', 'route-complete', 'emergency']);

function text(value) { return String(value || '').trim().toUpperCase(); }
function finite(value) { const n = Number(value); return Number.isFinite(n) ? n : null; }
function selectionKey(ac) {
  const hex = text(ac.hex).toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return `icao:${hex}`;
  if (text(ac.registration)) return `registration:${text(ac.registration)}`;
  if (text(ac.flight)) return `callsign:${text(ac.flight)}`;
  return `position:${finite(ac.lat) ?? ''}:${finite(ac.lon) ?? ''}`;
}

function globMatch(value, pattern) {
  const escaped = text(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(String(value || '').trim());
}

function matchFollowed(ac, followedFlights) {
  const flight = text(ac.flight), registration = text(ac.registration), hex = text(ac.hex).toLowerCase();
  const match = (followedFlights || []).find(item => item.enabled && (
    (item.match_type === 'callsign' && !!flight && globMatch(flight, item.match_value)) ||
    (item.match_type === 'registration' && registration === text(item.match_value)) ||
    (item.match_type === 'icao' && hex === text(item.match_value).toLowerCase())
  ));
  return match ? { matched: true, id: match.id, name: match.name } : { matched: false, id: null, name: null };
}

function listMatch(value, pair, matcher = (a, b) => text(a) === text(b)) {
  const include = pair?.include || [], exclude = pair?.exclude || [];
  if (exclude.some(x => matcher(value, x))) return false;
  return !include.length || include.some(x => matcher(value, x));
}

function airlinePrefix(ac) {
  const match = text(ac.flight).match(/^([A-Z0-9]{2,4}?)(?=\d)/);
  return match?.[1] || '';
}

function watchlistTags(ac) {
  return Array.isArray(ac._watchlist?.tags) ? ac._watchlist.tags.map(x => String(x || '').trim().toLowerCase()).filter(Boolean) : [];
}

function airportMatch(ac, preset) {
  if (preset.airport_mode === 'any' || !preset.airports.length) return true;
  const origin = text(ac.origin), destination = text(ac.destination);
  const originMatch = preset.airports.includes(origin), destinationMatch = preset.airports.includes(destination);
  if (preset.airport_mode === 'arriving') return destinationMatch;
  if (preset.airport_mode === 'departing') return originMatch;
  if (preset.airport_mode === 'either') return originMatch || destinationMatch;
  if (preset.airport_mode === 'exclude') return !originMatch && !destinationMatch;
  return true;
}

function matchesPreset(ac, preset) {
  const altitude = finite(ac.alt_baro) ?? 0, speed = finite(ac.gs), squawk = text(ac.squawk);
  const watched = !!ac._watchlist?.matched, watchCategory = String(ac._watchlist?.category || '').toLowerCase();
  if (!preset.categories.includes(ac.display_category)) return false;
  if (preset.hide_ground && ac.on_ground) return false;
  if (preset.require_route && !(ac.origin && ac.destination)) return false;
  if (altitude < preset.min_alt_ft || (preset.max_alt_ft && altitude > preset.max_alt_ft)) return false;
  if ((preset.min_speed_kt || preset.max_speed_kt) && speed == null) return false;
  if (preset.min_speed_kt && speed < preset.min_speed_kt) return false;
  if (preset.max_speed_kt && speed > preset.max_speed_kt) return false;
  if (!listMatch(airlinePrefix(ac), preset.airlines)) return false;
  if (!listMatch(text(ac.flight), preset.callsigns, globMatch)) return false;
  if (!listMatch(text(ac.registration), preset.registrations)) return false;
  if (!listMatch(text(ac.type), preset.aircraft_types)) return false;
  if (preset.emergency_only && !EMERGENCY_SQUAWKS.has(squawk)) return false;
  if (!preset.emergency_only && preset.squawks.length && !preset.squawks.includes(squawk)) return false;
  if (preset.watchlist_mode === 'only' && !watched) return false;
  if (preset.watchlist_mode === 'exclude' && watched) return false;
  const followed = !!ac.followed?.matched;
  if (preset.followed_mode === 'only' && !followed) return false;
  if (preset.followed_mode === 'exclude' && followed) return false;
  if (preset.watchlist_categories.length && (!watched || !preset.watchlist_categories.includes(watchCategory))) return false;
  const tags = watchlistTags(ac);
  if (preset.watchlist_tags.length && !preset.watchlist_tags.some(x => tags.includes(x))) return false;
  if (!airportMatch(ac, preset)) return false;
  return true;
}

function normalize(values, invert = false) {
  const present = values.filter(x => x != null), min = Math.min(...present), max = Math.max(...present);
  return values.map(value => {
    if (value == null) return 0;
    const result = max === min ? 1 : (value - min) / (max - min);
    return invert ? 1 - result : result;
  });
}

function classify(ac, preset) {
  const airports = preset.airports || [], origin = text(ac.origin), destination = text(ac.destination);
  const arriving = !!destination && (!airports.length || airports.includes(destination));
  const departing = !!origin && (!airports.length || airports.includes(origin));
  const watchlist = !!ac._watchlist?.matched, followed = !!ac.followed?.matched, priority = PRIORITY_CATEGORIES.has(ac.display_category);
  const route = !!(ac.origin && ac.destination), emergency = EMERGENCY_SQUAWKS.has(text(ac.squawk));
  return { arriving, departing, watchlist, followed, priority_category: priority, route_complete: route, emergency };
}

function rankAircraft(input, preset) {
  const matched = input.filter(ac => matchesPreset(ac, preset));
  const nearest = normalize(matched.map(ac => finite(ac.dist_nm)), true);
  const lowAltitude = normalize(matched.map(ac => finite(ac.alt_baro)), true);
  const highSpeed = normalize(matched.map(ac => finite(ac.gs)));
  const lowSpeed = normalize(matched.map(ac => finite(ac.gs)), true);
  const rows = matched.map((ac, index) => {
    const flags = classify(ac, preset);
    const signals = { nearest: nearest[index], lowest_altitude: lowAltitude[index], highest_speed: highSpeed[index],
      arriving: flags.arriving ? 1 : 0, departing: flags.departing ? 1 : 0, watchlist: flags.watchlist ? 1 : 0,
      followed: flags.followed ? 1 : 0,
      priority_category: flags.priority_category ? 1 : 0, route_complete: flags.route_complete ? 1 : 0,
      emergency: flags.emergency ? 1 : 0 };
    const mode = preset.ranking?.mode || 'nearest';
    let score, primaryReason = mode;
    if (mode === 'nearest') score = signals.nearest * 100;
    else if (mode === 'lowest-altitude') score = signals.lowest_altitude * 100;
    else if (mode === 'highest-speed') score = signals.highest_speed * 100;
    else if (mode === 'lowest-speed') score = lowSpeed[index] * 100;
    else if (mode === 'arriving-first') score = signals.arriving * 60 + signals.nearest * 40;
    else if (mode === 'departing-first') score = signals.departing * 60 + signals.nearest * 40;
    else if (mode === 'watchlist-first') score = signals.watchlist * 60 + signals.nearest * 40;
    else if (mode === 'followed-first') score = signals.followed * 60 + signals.nearest * 40;
    else if (mode === 'priority-category-first') score = signals.priority_category * 60 + signals.nearest * 40;
    else if (mode === 'route-complete-first') score = signals.route_complete * 60 + signals.nearest * 40;
    else {
      const weights = preset.ranking?.weights || {}, entries = Object.entries(signals);
      const raw = entries.reduce((sum, [key, value]) => sum + (Number(weights[key]) || 0) * value, 0);
      const min = entries.reduce((sum, [key]) => sum + Math.min(0, Number(weights[key]) || 0), 0);
      const max = entries.reduce((sum, [key]) => sum + Math.max(0, Number(weights[key]) || 0), 0);
      score = max === min ? signals.nearest * 100 : (raw - min) / (max - min) * 100;
      primaryReason = 'weighted';
    }
    const reasons = [];
    if (RANK_REASONS.has(primaryReason)) reasons.push(primaryReason);
    if (flags.emergency) reasons.push('emergency');
    if (flags.watchlist) reasons.push('watchlist');
    if (flags.followed) reasons.push('followed');
    if (flags.priority_category) reasons.push('priority-category');
    if (flags.arriving) reasons.push('arriving');
    if (flags.departing) reasons.push('departing');
    if (flags.route_complete) reasons.push('route-complete');
    return { ...ac, selection_key: selectionKey(ac), rank_score: Math.round(Math.max(0, Math.min(100, score)) * 10) / 10,
      rank_reasons: [...new Set(reasons)].filter(x => RANK_REASONS.has(x)) };
  });
  rows.sort((a, b) => b.rank_score - a.rank_score || (finite(a.dist_nm) ?? Infinity) - (finite(b.dist_nm) ?? Infinity) ||
    text(a.flight).localeCompare(text(b.flight)) || a.selection_key.localeCompare(b.selection_key));
  return rows.map((ac, index) => ({ ...ac, rank_position: index + 1 }));
}

module.exports = { EMERGENCY_SQUAWKS, RANK_REASONS, selectionKey, globMatch, matchFollowed, airportMatch, matchesPreset, rankAircraft };
