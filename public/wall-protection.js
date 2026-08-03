(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WallProtection = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const POSITIONS = [
    [0, 0], [-1, -1], [1, 1], [1, -1], [-1, 1],
    [0, -1], [0, 1], [-1, 0], [1, 0]
  ];
  const LAYOUT_VARIANTS = ['balanced', 'left', 'right', 'tight'];

  function resolve(profile = {}, state = {}) {
    const pixel = profile.pixel_shift || {};
    const layout = profile.layout_move || {};
    const paused = !profile.enabled || state.reducedMotion || state.settingsOpen || state.mode === 'blank';
    if (paused) return { active: false, x: 0, y: 0, inset: 0, layout: 'balanced' };

    const maximum = Number(pixel.maximum_pixels) || 0;
    const position = pixel.enabled === false ? POSITIONS[0]
      : POSITIONS[Math.abs(Number(state.pixelStep) || 0) % POSITIONS.length];
    return {
      active: true,
      x: position[0] * maximum,
      y: position[1] * maximum,
      inset: pixel.enabled === false ? 0 : maximum,
      layout: layout.enabled === false || state.mode === 'clock' ? 'balanced'
        : LAYOUT_VARIANTS[Math.abs(Number(state.layoutStep) || 0) % LAYOUT_VARIANTS.length]
    };
  }

  return { POSITIONS, LAYOUT_VARIANTS, resolve };
});
