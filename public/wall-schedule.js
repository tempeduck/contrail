(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WallSchedule = api;
})(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const DAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  function minutes(time) {
    const [hour, minute] = String(time).split(':').map(Number);
    return hour * 60 + minute;
  }

  function localParts(instant, timezone) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(instant);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return { day: DAY_INDEX[values.weekday], minute: Number(values.hour) * 60 + Number(values.minute) };
  }

  function windowContains(window, local) {
    const start = minutes(window.start);
    const end = minutes(window.end);
    const days = new Set(window.days);
    if (start < end) return days.has(DAYS[local.day]) && local.minute >= start && local.minute < end;
    const previousDay = DAYS[(local.day + 6) % 7];
    return (days.has(DAYS[local.day]) && local.minute >= start)
      || (days.has(previousDay) && local.minute < end);
  }

  function timeWindowContains(startTime, endTime, minute) {
    const start = minutes(startTime);
    const end = minutes(endTime);
    return start < end ? minute >= start && minute < end : minute >= start || minute < end;
  }

  function stateAt(profile, instant, takeover) {
    const schedule = profile.schedule;
    const night = profile.night;
    const local = localParts(instant, schedule.timezone);
    const active = !schedule.enabled || schedule.windows.some(window => windowContains(window, local));
    const atNight = night.enabled && timeWindowContains(night.start, night.end, local.minute);
    const takeoverAllowed = active || schedule.allow_takeovers_outside_hours;
    const mode = active ? 'normal' : schedule.outside_mode;
    const state = active
      ? (atNight ? 'active-night' : 'active-day')
      : `inactive-${mode}`;
    let brightness = atNight ? night.brightness_percent : 100;
    if (!active && mode === 'dim') brightness = Math.min(brightness, schedule.outside_brightness_percent);
    return {
      state,
      active,
      night: atNight,
      mode,
      theme: atNight ? night.theme : profile.theme,
      brightness_percent: brightness,
      render_normal: active || mode === 'normal' || mode === 'dim',
      render_takeover: Boolean(takeover) && takeoverAllowed,
      allow_takeovers: takeoverAllowed,
      rotate: active || mode === 'normal' || mode === 'dim'
    };
  }

  function presentationKey(result) {
    return [result.state, result.theme, result.brightness_percent, result.allow_takeovers].join('|');
  }

  function nextTransition(profile, instant, takeover) {
    if (!profile.schedule.enabled && !profile.night.enabled) return null;
    const initial = presentationKey(stateAt(profile, instant, takeover));
    const start = new Date(instant).getTime();
    const firstMinute = start - (start % 60_000) + 60_000;
    for (let time = firstMinute; time <= start + 8 * 24 * 60 * 60 * 1000; time += 60_000) {
      if (presentationKey(stateAt(profile, new Date(time), takeover)) !== initial) return new Date(time).toISOString();
    }
    return null;
  }

  function resolve(profile, instant = new Date(), options = {}) {
    const date = instant instanceof Date ? instant : new Date(instant);
    if (Number.isNaN(date.getTime())) throw new Error('invalid schedule instant');
    const normalized = options.bypass
      ? { ...profile, schedule: { ...profile.schedule, enabled: false }, night: { ...profile.night, enabled: false } }
      : profile;
    const result = stateAt(normalized, date, options.takeover);
    return { ...result, timezone: normalized.schedule.timezone,
      next_transition_at: options.includeNextTransition === false ? null : nextTransition(normalized, date, options.takeover) };
  }

  return { resolve, windowContains, timeWindowContains };
});
