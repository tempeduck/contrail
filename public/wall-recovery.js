(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WallRecovery = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const HEALTHY_DELAY_MS = 12_000;
  const BACKOFF_MS = [2_000, 4_000, 8_000, 15_000, 30_000, 60_000];
  const CACHE_MAX_AGE_MS = 10 * 60_000;
  const CACHE_MAX_BYTES = 512 * 1024;
  const RELOAD_WINDOW_MS = 30 * 60_000;
  const RELOAD_MAX_ATTEMPTS = 2;

  function nextDelay(failures) {
    const count = Math.max(0, Number(failures) || 0);
    return count ? BACKOFF_MS[Math.min(count - 1, BACKOFF_MS.length - 1)] : HEALTHY_DELAY_MS;
  }

  function pick(source, keys) {
    const output = {};
    for (const key of keys) if (source?.[key] !== undefined) output[key] = source[key];
    return output;
  }

  const AIRCRAFT_FIELDS = ['hex', 'flight', 'dist_nm', 'alt_baro', 'gs', 'track', 'vert_rate', 'on_ground',
    'category', 'display_category', 'squawk', 'registration', 'type', 'manufacturer',
    'origin', 'destination', 'origin_name', 'destination_name', 'airline_name', 'route_km', 'dest_dist_km',
    'progress', 'selection_key', 'rank_score', 'rank_reasons'];

  function sanitizeAircraft(row) {
    const safe = pick(row, AIRCRAFT_FIELDS);
    if (row?.watchlist) safe.watchlist = pick(row.watchlist, ['matched', 'category']);
    if (row?.followed) safe.followed = pick(row.followed, ['matched', 'id', 'name']);
    if (row?.context) safe.context = pick(row.context, ['route_context', 'remaining_distance_km',
      'estimated_minutes_remaining', 'estimated_arrival_at', 'estimate_source', 'nearby_place']);
    return safe;
  }

  function sanitizeResponse(input = {}) {
    return {
      updated_at: input.updated_at || null,
      stale: !!input.stale,
      station: pick(input.station, ['alt_ft']),
      preset: pick(input.preset, ['id', 'name', 'enabled', 'count', 'rotate_seconds', 'units', 'show_photo', 'followed_mode']),
      area: pick(input.area, ['id', 'name', 'type']),
      aircraft: (Array.isArray(input.aircraft) ? input.aircraft : []).slice(0, 100).map(sanitizeAircraft),
      followed_status: (Array.isArray(input.followed_status) ? input.followed_status : []).slice(0, 5)
        .map(row => pick(row, ['id', 'name', 'present', 'selection_key'])),
      takeover_candidates: []
    };
  }

  function contextKey(displayId, presetId) {
    return JSON.stringify([String(displayId || ''), String(presetId || '')]);
  }

  function createEnvelope(input, context, now = Date.now(), maxBytes = CACHE_MAX_BYTES) {
    const data = sanitizeResponse(input);
    const envelope = { version: 1, context: String(context), saved_at: Number(now), truncated: false, data };
    let json = JSON.stringify(envelope);
    while (json.length > maxBytes && data.aircraft.length) {
      data.aircraft.pop(); envelope.truncated = true; json = JSON.stringify(envelope);
    }
    return json.length <= maxBytes ? json : null;
  }

  function restoreEnvelope(raw, context, now = Date.now(), maxAgeMs = CACHE_MAX_AGE_MS, maxBytes = CACHE_MAX_BYTES) {
    if (!raw || String(raw).length > maxBytes) return null;
    try {
      const envelope = JSON.parse(raw);
      if (envelope.version !== 1 || envelope.context !== String(context) || !envelope.data) return null;
      const age = Number(now) - Number(envelope.saved_at);
      if (!Number.isFinite(age) || age < 0 || age > maxAgeMs) return null;
      return { data: sanitizeResponse(envelope.data), saved_at: envelope.saved_at, age_ms: age, truncated: !!envelope.truncated };
    } catch { return null; }
  }

  function reloadDecision(config = {}, failures = 0, online = true, attempts = [], now = Date.now()) {
    const recent = (Array.isArray(attempts) ? attempts : []).map(Number)
      .filter(value => Number.isFinite(value) && value <= now && now - value < RELOAD_WINDOW_MS);
    const threshold = Math.max(3, Number(config.reload_after_failures) || 10);
    const reload = !!config.auto_reload && !!online && Number(failures) >= threshold && recent.length < RELOAD_MAX_ATTEMPTS;
    return { reload, attempts: reload ? [...recent, Number(now)] : recent, remaining: Math.max(0, RELOAD_MAX_ATTEMPTS - recent.length - (reload ? 1 : 0)) };
  }

  function createScheduler(run, timers = {}) {
    const set = timers.setTimeout || setTimeout;
    const clear = timers.clearTimeout || clearTimeout;
    let timer = null, inFlight = false, queued = false, stopped = false, delay = null;
    async function execute() {
      timer = null;
      if (stopped) return;
      if (inFlight) { queued = true; return; }
      inFlight = true;
      let next = HEALTHY_DELAY_MS;
      try { next = await run(); }
      finally {
        inFlight = false;
        if (stopped) return;
        if (queued) { queued = false; schedule(0); }
        else schedule(Number.isFinite(Number(next)) ? Math.max(0, Number(next)) : HEALTHY_DELAY_MS);
      }
    }
    function schedule(nextDelayMs = 0) {
      if (stopped) return;
      if (timer != null) clear(timer);
      delay = Math.max(0, Number(nextDelayMs) || 0);
      timer = set(execute, delay);
    }
    function request() {
      if (stopped) return;
      if (inFlight) queued = true;
      else schedule(0);
    }
    function stop() { stopped = true; if (timer != null) clear(timer); timer = null; }
    function state() { return { in_flight: inFlight, queued, next_delay_ms: delay, scheduled: timer != null }; }
    return { schedule, request, stop, state };
  }

  return { HEALTHY_DELAY_MS, BACKOFF_MS, CACHE_MAX_AGE_MS, CACHE_MAX_BYTES, RELOAD_WINDOW_MS,
    RELOAD_MAX_ATTEMPTS, nextDelay, sanitizeResponse, contextKey, createEnvelope, restoreEnvelope,
    reloadDecision, createScheduler };
});
