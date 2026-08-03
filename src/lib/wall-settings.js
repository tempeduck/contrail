'use strict';

const fs = require('fs');
const path = require('path');

// Override is useful for isolated validation and container layouts; production
// defaults to the normal gitignored data directory.
const FILE = process.env.WALL_SETTINGS_PATH || path.join(__dirname, '../../data/wall-settings.json');
const CATEGORIES = ['commercial', 'ga', 'helicopter', 'military', 'government', 'police', 'unknown'];
const LAYOUTS = ['default', 'technical', 'compact', 'hero', 'arrivals', 'text-only'];
const DISPLAY_FIELDS = ['logo', 'identity', 'aircraft', 'route', 'progress', 'altitude', 'speed', 'heading', 'vertical_rate', 'distance', 'bearing', 'squawk', 'category', 'updated', 'route_context', 'remaining', 'nearby_place', 'route_confidence'];
const RANKING_MODES = ['nearest', 'lowest-altitude', 'highest-speed', 'lowest-speed', 'arriving-first', 'departing-first', 'watchlist-first', 'followed-first', 'priority-category-first', 'route-complete-first', 'weighted'];
const RANKING_SIGNALS = ['nearest', 'lowest_altitude', 'highest_speed', 'arriving', 'departing', 'watchlist', 'followed', 'priority_category', 'route_complete', 'emergency'];
const WATCHLIST_CATEGORIES = ['military', 'government', 'police', 'civilian', 'other'];
const TAKEOVER_CATEGORIES = ['military', 'government', 'police'];
const TAKEOVER_DURATIONS = [15, 30, 45, 60, 120, 300];
const TAKEOVER_COOLDOWNS = [0, 60, 120, 300, 600, 1800];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const THEMES = ['dark', 'midnight', 'high-contrast'];
const OUTSIDE_MODES = ['normal', 'dim', 'clock', 'blank'];
const PIXEL_SHIFT_PIXELS = [2, 4, 6, 8];
const PIXEL_SHIFT_INTERVALS = [60, 120, 300, 600];
const LAYOUT_MOVE_INTERVALS = [5, 15, 30, 60];
const DEFAULT_RANKING = { mode: 'nearest', weights: Object.fromEntries(RANKING_SIGNALS.map(x => [x, 0])) };
const DEFAULT_STABILITY = { minimum_slot_seconds: 20, takeover_score_delta: 25, maximum_slot_seconds: 0 };
const DEFAULT_TAKEOVER = {
  enabled: false, presentation_display_id: null, resume_mode: 'resume', rules: {
    followed: { enabled: false, priority: 80, duration_seconds: 45, cooldown_seconds: 300 },
    watchlist: { enabled: false, priority: 70, duration_seconds: 30, cooldown_seconds: 300 },
    emergency: { enabled: false, priority: 100, duration_seconds: 60, cooldown_seconds: 300 },
    proximity: { enabled: false, priority: 60, duration_seconds: 30, cooldown_seconds: 120, maximum_distance_nm: 2, maximum_altitude_ft: 3000 },
    priority_category: { enabled: false, priority: 65, duration_seconds: 30, cooldown_seconds: 300, categories: [...TAKEOVER_CATEGORIES] }
  }
};
const DEFAULT_SCHEDULE = { enabled: false, timezone: 'America/Chicago', windows: [], outside_mode: 'normal', outside_brightness_percent: 25, allow_takeovers_outside_hours: false };
const DEFAULT_NIGHT = { enabled: false, start: '21:00', end: '06:00', theme: 'midnight', brightness_percent: 55 };
const DEFAULT_VISUAL_PROTECTION = {
  enabled: false,
  pixel_shift: { enabled: true, maximum_pixels: 4, interval_seconds: 120 },
  layout_move: { enabled: true, interval_minutes: 15 }
};
const DEFAULT_RECOVERY = { session_cache: true, auto_reload: false, reload_after_failures: 10 };
const DEFAULT_DISPLAY = {
  id: 'default', name: 'Default display', enabled: true, preset_ids: ['overhead'], layout: 'default', count: 3,
  fields: ['logo', 'identity', 'aircraft', 'route', 'progress', 'altitude', 'speed', 'heading', 'vertical_rate', 'distance', 'bearing'],
  scale: 1, page_rotate_seconds: 10, preset_rotate_seconds: 30, units: 'us', show_photo: false,
  show_clock: true, theme: 'dark', accent: '#3b82f6', stability: DEFAULT_STABILITY, takeover: DEFAULT_TAKEOVER,
  schedule: DEFAULT_SCHEDULE, night: DEFAULT_NIGHT, visual_protection: DEFAULT_VISUAL_PROTECTION, recovery: DEFAULT_RECOVERY
};
const DEFAULTS = {
  version: 5,
  followed_flights: [],
  areas: [{ id: 'receiver', name: 'Receiver area', type: 'receiver', radius_nm: 25, enabled: true }],
  presets: [{ id: 'overhead', name: 'Overhead', enabled: true, area_id: 'receiver', categories: CATEGORIES,
    min_alt_ft: 0, max_alt_ft: 0, airport_mode: 'any', airports: [], require_route: false,
    hide_ground: true, count: 3, rotate_seconds: 10, units: 'us', show_photo: false }],
  displays: [DEFAULT_DISPLAY]
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function id(value) { return String(value || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48); }
function number(value, min, max, fallback) { const n = Number(value); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback; }
function coord(value, key) { const n = Number(value?.[key]); const max = key === 'lat' ? 90 : 180; if (!Number.isFinite(n) || n < -max || n > max) throw new Error(`invalid ${key}`); return n; }
function stringList(value, pattern, maxLength = 24, limit = 25, lower = false) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(x => String(x || '').trim().slice(0, maxLength))
    .map(x => lower ? x.toLowerCase() : x.toUpperCase()).filter(x => x && pattern.test(x)))].slice(0, limit);
}
function listPair(value, pattern, maxLength) {
  return { include: stringList(value?.include, pattern, maxLength), exclude: stringList(value?.exclude, pattern, maxLength) };
}

function strictInteger(value, min, max, label, fallback) {
  if (value == null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error(`${label} must be an integer from ${min} to ${max}`);
  return parsed;
}

function validTime(value, label) {
  const time = String(value || '');
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`${label} must use HH:MM`);
  return time;
}

function validTimezone(value) {
  const timezone = String(value || '').trim();
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(); }
  catch { throw new Error('schedule timezone must be a valid IANA timezone'); }
  return timezone;
}

function validateSchedule(raw = {}) {
  raw = raw || {};
  const timezone = validTimezone(raw.timezone ?? DEFAULT_SCHEDULE.timezone);
  const rawWindows = raw.windows ?? DEFAULT_SCHEDULE.windows;
  if (!Array.isArray(rawWindows)) throw new Error('schedule windows must be a list');
  if (rawWindows.length > 14) throw new Error('schedule supports at most 14 windows');
  const windows = rawWindows.map((window, index) => {
    const windowId = id(window?.id);
    if (!windowId) throw new Error(`schedule window ${index + 1} requires an id`);
    const days = Array.isArray(window.days) ? [...new Set(window.days.map(day => String(day).toLowerCase()))] : [];
    if (!days.length || days.some(day => !DAYS.includes(day))) throw new Error(`schedule window ${windowId} requires valid days`);
    const start = validTime(window.start, `schedule window ${windowId} start`);
    const end = validTime(window.end, `schedule window ${windowId} end`);
    if (start === end) throw new Error(`schedule window ${windowId} start and end must differ`);
    return { id: windowId, days, start, end };
  });
  if (new Set(windows.map(window => window.id)).size !== windows.length) throw new Error('schedule window ids must be unique');
  const outsideMode = raw.outside_mode ?? DEFAULT_SCHEDULE.outside_mode;
  if (!OUTSIDE_MODES.includes(outsideMode)) throw new Error('invalid outside-hours mode');
  return {
    enabled: !!raw.enabled,
    timezone,
    windows,
    outside_mode: outsideMode,
    outside_brightness_percent: strictInteger(raw.outside_brightness_percent, 10, 100, 'outside brightness', DEFAULT_SCHEDULE.outside_brightness_percent),
    allow_takeovers_outside_hours: !!raw.allow_takeovers_outside_hours
  };
}

function validateNight(raw = {}) {
  raw = raw || {};
  const start = validTime(raw.start ?? DEFAULT_NIGHT.start, 'night start');
  const end = validTime(raw.end ?? DEFAULT_NIGHT.end, 'night end');
  if (start === end) throw new Error('night start and end must differ');
  const theme = raw.theme ?? DEFAULT_NIGHT.theme;
  if (!THEMES.includes(theme)) throw new Error('invalid night theme');
  return { enabled: !!raw.enabled, start, end, theme,
    brightness_percent: strictInteger(raw.brightness_percent, 10, 100, 'night brightness', DEFAULT_NIGHT.brightness_percent) };
}

function validateVisualProtection(raw = {}) {
  raw = raw || {};
  const pixelShift = raw.pixel_shift || {};
  const layoutMove = raw.layout_move || {};
  const maximumPixels = pixelShift.maximum_pixels ?? DEFAULT_VISUAL_PROTECTION.pixel_shift.maximum_pixels;
  const pixelInterval = pixelShift.interval_seconds ?? DEFAULT_VISUAL_PROTECTION.pixel_shift.interval_seconds;
  const layoutInterval = layoutMove.interval_minutes ?? DEFAULT_VISUAL_PROTECTION.layout_move.interval_minutes;
  if (!PIXEL_SHIFT_PIXELS.includes(Number(maximumPixels))) throw new Error('invalid pixel-shift distance');
  if (!PIXEL_SHIFT_INTERVALS.includes(Number(pixelInterval))) throw new Error('invalid pixel-shift interval');
  if (!LAYOUT_MOVE_INTERVALS.includes(Number(layoutInterval))) throw new Error('invalid layout-move interval');
  return {
    enabled: !!raw.enabled,
    pixel_shift: { enabled: pixelShift.enabled !== false, maximum_pixels: Number(maximumPixels), interval_seconds: Number(pixelInterval) },
    layout_move: { enabled: layoutMove.enabled !== false, interval_minutes: Number(layoutInterval) }
  };
}

function validateRecovery(raw = {}) {
  raw = raw || {};
  return {
    session_cache: raw.session_cache !== false,
    auto_reload: !!raw.auto_reload,
    reload_after_failures: strictInteger(raw.reload_after_failures, 3, 100, 'reload failure threshold', DEFAULT_RECOVERY.reload_after_failures)
  };
}

function validateFollowed(raw) {
  const matchType = ['callsign', 'registration', 'icao'].includes(raw.match_type) ? raw.match_type : '';
  let matchValue = String(raw.match_value || '').trim();
  if (matchType === 'callsign') matchValue = matchValue.toUpperCase();
  if (matchType === 'registration') matchValue = matchValue.toUpperCase();
  if (matchType === 'icao') matchValue = matchValue.toLowerCase();
  const patterns = { callsign: /^[A-Z0-9*?-]{1,24}$/, registration: /^[A-Z0-9-]{2,12}$/, icao: /^[0-9a-f]{6}$/ };
  const followed = { id: id(raw.id || raw.name), name: String(raw.name || '').trim().slice(0, 80), enabled: raw.enabled !== false,
    match_type: matchType, match_value: matchValue };
  if (!followed.id || !followed.name) throw new Error('followed flight id and name are required');
  if (!patterns[matchType]?.test(matchValue)) throw new Error(`invalid followed flight ${matchType || 'match type'}`);
  return followed;
}

function validateArea(raw) {
  const area = { id: id(raw.id || raw.name), name: String(raw.name || '').trim().slice(0, 80), type: raw.type, enabled: raw.enabled !== false };
  if (!area.id || !area.name) throw new Error('area id and name are required');
  if (!['receiver', 'circle', 'polygon'].includes(area.type)) throw new Error('invalid area type');
  if (area.type === 'receiver') area.radius_nm = number(raw.radius_nm, 1, 300, 25);
  if (area.type === 'circle') {
    area.center = { lat: coord(raw.center, 'lat'), lon: coord(raw.center, 'lon') };
    area.radius_nm = number(raw.radius_nm, 1, 300, 25);
  }
  if (area.type === 'polygon') {
    if (!Array.isArray(raw.points) || raw.points.length < 3 || raw.points.length > 100) throw new Error('polygon requires 3–100 points');
    area.points = raw.points.map(p => ({ lat: coord(p, 'lat'), lon: coord(p, 'lon') }));
    if (Math.max(...area.points.map(p => p.lon)) - Math.min(...area.points.map(p => p.lon)) > 180) throw new Error('polygon may not cross the antimeridian');
  }
  return area;
}

function validatePreset(raw, areaIds) {
  const ranking = raw.ranking || {};
  const preset = {
    id: id(raw.id || raw.name), name: String(raw.name || '').trim().slice(0, 80), enabled: raw.enabled !== false,
    area_id: id(raw.area_id), categories: Array.isArray(raw.categories) ? raw.categories.filter(x => CATEGORIES.includes(x)) : [...CATEGORIES],
    min_alt_ft: number(raw.min_alt_ft, 0, 100000, 0), max_alt_ft: number(raw.max_alt_ft, 0, 100000, 0),
    airport_mode: ['any', 'arriving', 'departing', 'either', 'exclude'].includes(raw.airport_mode) ? raw.airport_mode : 'any',
    airports: Array.isArray(raw.airports) ? [...new Set(raw.airports.map(x => String(x).trim().toUpperCase()).filter(x => /^[A-Z0-9]{3,4}$/.test(x)))].slice(0, 20) : [],
    require_route: !!raw.require_route, hide_ground: raw.hide_ground !== false,
    min_speed_kt: number(raw.min_speed_kt, 0, 1500, 0), max_speed_kt: number(raw.max_speed_kt, 0, 1500, 0),
    airlines: listPair(raw.airlines, /^[A-Z0-9]{2,4}$/, 4),
    callsigns: listPair(raw.callsigns, /^[A-Z0-9*?-]{1,24}$/, 24),
    registrations: listPair(raw.registrations, /^[A-Z0-9-]{2,12}$/, 12),
    aircraft_types: listPair(raw.aircraft_types, /^[A-Z0-9-]{2,12}$/, 12),
    squawks: stringList(raw.squawks, /^\d{4}$/, 4), emergency_only: !!raw.emergency_only,
    watchlist_mode: ['any', 'only', 'exclude'].includes(raw.watchlist_mode) ? raw.watchlist_mode : 'any',
    followed_mode: ['any', 'only', 'exclude'].includes(raw.followed_mode) ? raw.followed_mode : 'any',
    watchlist_categories: stringList(raw.watchlist_categories, /^[A-Z]+$/, 16).map(x => x.toLowerCase()).filter(x => WATCHLIST_CATEGORIES.includes(x)),
    watchlist_tags: stringList(raw.watchlist_tags, /^[\w .:/-]+$/i, 40, 25, true),
    ranking: { mode: RANKING_MODES.includes(ranking.mode) ? ranking.mode : 'nearest',
      weights: Object.fromEntries(RANKING_SIGNALS.map(x => [x, number(ranking.weights?.[x], -100, 100, 0)])) },
    count: number(raw.count, 1, 5, 3), rotate_seconds: [0, 5, 10, 15].includes(Number(raw.rotate_seconds)) ? Number(raw.rotate_seconds) : 10,
    units: raw.units === 'metric' ? 'metric' : 'us', show_photo: !!raw.show_photo
  };
  if (!preset.id || !preset.name) throw new Error('preset id and name are required');
  if (!areaIds.has(preset.area_id)) throw new Error('preset references an unknown area');
  if (!preset.categories.length) preset.categories = [...CATEGORIES];
  if (preset.max_alt_ft && preset.max_alt_ft < preset.min_alt_ft) throw new Error('maximum altitude must be above minimum altitude');
  if (preset.max_speed_kt && preset.max_speed_kt < preset.min_speed_kt) throw new Error('maximum speed must be above minimum speed');
  return preset;
}

function validateDisplay(raw, presetIds) {
  const stability = raw.stability || {};
  const takeover = raw.takeover || {}, takeoverRules = takeover.rules || {};
  const rule = (name, fallback) => {
    const value = takeoverRules[name] || {};
    return { enabled: !!value.enabled, priority: Math.round(number(value.priority, 1, 100, fallback.priority)),
      duration_seconds: TAKEOVER_DURATIONS.includes(Number(value.duration_seconds)) ? Number(value.duration_seconds) : fallback.duration_seconds,
      cooldown_seconds: TAKEOVER_COOLDOWNS.includes(Number(value.cooldown_seconds)) ? Number(value.cooldown_seconds) : fallback.cooldown_seconds };
  };
  const display = {
    id: id(raw.id || raw.name), name: String(raw.name || '').trim().slice(0, 80), enabled: raw.enabled !== false,
    preset_ids: Array.isArray(raw.preset_ids) ? [...new Set(raw.preset_ids.map(id).filter(x => presetIds.has(x)))].slice(0, 20) : [],
    layout: LAYOUTS.includes(raw.layout) ? raw.layout : 'default',
    count: number(raw.count, 1, 5, 3),
    fields: Array.isArray(raw.fields) ? [...new Set(raw.fields.filter(x => DISPLAY_FIELDS.includes(x)))] : [...DEFAULT_DISPLAY.fields],
    scale: number(raw.scale, 0.75, 1.5, 1),
    page_rotate_seconds: [0, 5, 10, 15, 30].includes(Number(raw.page_rotate_seconds)) ? Number(raw.page_rotate_seconds) : 10,
    preset_rotate_seconds: [0, 15, 30, 60, 120].includes(Number(raw.preset_rotate_seconds)) ? Number(raw.preset_rotate_seconds) : 30,
    units: raw.units === 'metric' ? 'metric' : 'us', show_photo: !!raw.show_photo,
    show_clock: raw.show_clock !== false,
    theme: THEMES.includes(raw.theme) ? raw.theme : 'dark',
    accent: /^#[0-9a-f]{6}$/i.test(String(raw.accent || '')) ? String(raw.accent).toLowerCase() : '#3b82f6',
    stability: {
      minimum_slot_seconds: [0, 10, 20, 30, 60, 120].includes(Number(stability.minimum_slot_seconds)) ? Number(stability.minimum_slot_seconds) : 20,
      takeover_score_delta: number(stability.takeover_score_delta, 0, 100, 25),
      maximum_slot_seconds: [0, 30, 60, 120, 300, 600].includes(Number(stability.maximum_slot_seconds)) ? Number(stability.maximum_slot_seconds) : 0
    },
    takeover: {
      enabled: !!takeover.enabled,
      presentation_display_id: id(takeover.presentation_display_id) || null,
      resume_mode: takeover.resume_mode === 'restart' ? 'restart' : 'resume',
      rules: {
        followed: rule('followed', DEFAULT_TAKEOVER.rules.followed),
        watchlist: rule('watchlist', DEFAULT_TAKEOVER.rules.watchlist),
        emergency: rule('emergency', DEFAULT_TAKEOVER.rules.emergency),
        proximity: { ...rule('proximity', DEFAULT_TAKEOVER.rules.proximity),
          maximum_distance_nm: number(takeoverRules.proximity?.maximum_distance_nm, 0, 100, 2),
          maximum_altitude_ft: number(takeoverRules.proximity?.maximum_altitude_ft, 0, 100000, 3000) },
        priority_category: { ...rule('priority_category', DEFAULT_TAKEOVER.rules.priority_category),
          categories: Array.isArray(takeoverRules.priority_category?.categories)
            ? [...new Set(takeoverRules.priority_category.categories.filter(x => TAKEOVER_CATEGORIES.includes(x)))]
            : [...TAKEOVER_CATEGORIES] }
      }
    },
    schedule: validateSchedule(raw.schedule),
    night: validateNight(raw.night),
    visual_protection: validateVisualProtection(raw.visual_protection),
    recovery: validateRecovery(raw.recovery)
  };
  if (!display.id || !display.name) throw new Error('display id and name are required');
  if (!display.preset_ids.length) throw new Error('display requires at least one known preset');
  if (!display.fields.length) display.fields = ['identity'];
  if (display.stability.maximum_slot_seconds && display.stability.maximum_slot_seconds <= display.stability.minimum_slot_seconds) throw new Error('maximum slot time must be above minimum slot time');
  if (display.takeover.rules.proximity.enabled && !display.takeover.rules.proximity.maximum_distance_nm && !display.takeover.rules.proximity.maximum_altitude_ft) throw new Error('proximity takeover requires a distance or altitude threshold');
  if (display.takeover.rules.priority_category.enabled && !display.takeover.rules.priority_category.categories.length) throw new Error('priority category takeover requires at least one category');
  return display;
}

function validate(raw) {
  const followedFlights = (Array.isArray(raw?.followed_flights) ? raw.followed_flights : []).map(validateFollowed);
  if (followedFlights.length > 5) throw new Error('a maximum of five followed flights is allowed');
  if (new Set(followedFlights.map(x => x.id)).size !== followedFlights.length) throw new Error('followed flight ids must be unique');
  const enabledMatches = followedFlights.filter(x => x.enabled).map(x => `${x.match_type}:${x.match_value}`);
  if (new Set(enabledMatches).size !== enabledMatches.length) throw new Error('enabled followed flight matches must be unique');
  const areas = (Array.isArray(raw?.areas) ? raw.areas : DEFAULTS.areas).map(validateArea);
  const areaIds = new Set(areas.map(x => x.id));
  if (areaIds.size !== areas.length) throw new Error('area ids must be unique');
  const presets = (Array.isArray(raw?.presets) ? raw.presets : DEFAULTS.presets).map(x => validatePreset(x, areaIds));
  const presetIds = new Set(presets.map(x => x.id));
  if (presetIds.size !== presets.length) throw new Error('preset ids must be unique');
  const rawDisplays = Array.isArray(raw?.displays) ? raw.displays
    : presets.length ? [{ ...DEFAULT_DISPLAY, preset_ids: [presets[0].id] }] : [];
  const displays = rawDisplays.map(x => validateDisplay(x, presetIds));
  const displayIds = new Set(displays.map(x => x.id));
  if (displayIds.size !== displays.length) throw new Error('display ids must be unique');
  for (const display of displays) {
    const presentationId = display.takeover.presentation_display_id;
    if (presentationId && (!displayIds.has(presentationId) || presentationId === display.id)) throw new Error('takeover presentation must reference another known display');
  }
  return { version: 5, followed_flights: followedFlights, areas, presets, displays };
}

function load() {
  try { return validate(JSON.parse(fs.readFileSync(FILE, 'utf8'))); }
  catch (e) { if (e.code !== 'ENOENT') console.error('[wall-settings] load failed:', e.message); return validate(clone(DEFAULTS)); }
}

function save(value) {
  const clean = validate(value);
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(clean, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  return clean;
}

function publicPreset({ id, name, enabled, area_id, count, rotate_seconds, units, show_photo, followed_mode }) {
  return { id, name, enabled, area_id, count, rotate_seconds, units, show_photo, followed_mode };
}

function publicConfig() {
  const data = load();
  const presets = data.presets.filter(x => x.enabled);
  const presetIds = new Set(presets.map(x => x.id));
  return {
    version: data.version,
    areas: data.areas.filter(x => x.enabled).map(({ id, name, type }) => ({ id, name, type })),
    presets: presets.map(publicPreset),
    displays: data.displays.filter(x => x.enabled)
      .map(x => ({ ...x, preset_ids: x.preset_ids.filter(id => presetIds.has(id)) }))
      .filter(x => x.preset_ids.length)
  };
}

module.exports = { FILE, CATEGORIES, LAYOUTS, DISPLAY_FIELDS, RANKING_MODES, RANKING_SIGNALS, WATCHLIST_CATEGORIES, TAKEOVER_CATEGORIES, DEFAULT_RANKING, DEFAULT_STABILITY, DEFAULT_TAKEOVER, DEFAULT_SCHEDULE, DEFAULT_NIGHT, DEFAULT_VISUAL_PROTECTION, DEFAULT_RECOVERY, DEFAULT_DISPLAY, DEFAULTS, load, save, validate, publicPreset, publicConfig };
