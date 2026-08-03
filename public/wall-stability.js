(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.WallStability = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function key(ac) {
    if (ac?.selection_key) return ac.selection_key;
    const hex = String(ac?.hex || '').trim().toLowerCase();
    if (hex) return `icao:${hex}`;
    const registration = String(ac?.registration || '').trim().toUpperCase();
    if (registration) return `registration:${registration}`;
    const flight = String(ac?.flight || '').trim().toUpperCase();
    return flight ? `callsign:${flight}` : '';
  }

  function score(ac, index, total) {
    const explicit = Number(ac?.rank_score);
    if (Number.isFinite(explicit)) return explicit;
    return total <= 1 ? 100 : 100 - index / (total - 1) * 100;
  }

  function create() {
    let slots = [], activeContext = null;

    function reset() { slots = []; activeContext = null; }

    function reconcile(input, stability = {}, context = '', now = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
      const unique = [], seen = new Set();
      for (const ac of input || []) { const id = key(ac); if (id && !seen.has(id)) { seen.add(id); unique.push(ac); } }
      if (activeContext !== context) { slots = []; activeContext = context; }
      const byKey = new Map(unique.map((ac, index) => [key(ac), { ac, score: score(ac, index, unique.length) }]));
      const minimumMs = Math.max(0, Number(stability.minimum_slot_seconds) || 0) * 1000;
      const maximumMs = Math.max(0, Number(stability.maximum_slot_seconds) || 0) * 1000;
      const delta = Math.max(0, Number(stability.takeover_score_delta) || 0);
      const next = [], used = new Set();

      for (let index = 0; index < unique.length; index++) {
        const old = slots[index], occupant = old && !used.has(old.key) ? byKey.get(old.key) : null;
        let challengerEntry = unique.map((ac, rankedIndex) => ({ key: key(ac), ac, score: score(ac, rankedIndex, unique.length) }))
          .find(x => !used.has(x.key));
        if (occupant && challengerEntry?.key === old.key) {
          const elapsed = Math.max(0, now - old.since);
          if (maximumMs && elapsed >= maximumMs && unique.length > 1) {
            challengerEntry = unique.map((ac, rankedIndex) => ({ key: key(ac), ac, score: score(ac, rankedIndex, unique.length) }))
              .find(x => !used.has(x.key) && x.key !== old.key) || challengerEntry;
          }
        }

        let chosen = challengerEntry;
        if (occupant && challengerEntry && challengerEntry.key !== old.key) {
          const elapsed = Math.max(0, now - old.since), maximumExpired = maximumMs > 0 && elapsed >= maximumMs;
          const mayReplace = elapsed >= minimumMs || challengerEntry.score - occupant.score >= delta || maximumExpired;
          if (!mayReplace) chosen = { key: old.key, ac: occupant.ac, score: occupant.score };
        } else if (occupant && !challengerEntry) chosen = { key: old.key, ac: occupant.ac, score: occupant.score };
        if (!chosen || used.has(chosen.key)) continue;
        used.add(chosen.key);
        next.push({ key: chosen.key, since: old?.key === chosen.key ? old.since : now });
      }

      for (const ac of unique) {
        const id = key(ac); if (!used.has(id)) { used.add(id); next.push({ key: id, since: now }); }
      }
      slots = next;
      return slots.map(slot => byKey.get(slot.key)?.ac).filter(Boolean);
    }

    return { reconcile, reset, inspect: () => slots.map(x => ({ ...x })) };
  }

  return { key, create };
});
