const SOURCE_ALIASES = new Map([
  ['routeset', 'routeset'],
  ['adsbdb', 'adsbdb'],
  ['aeroapi', 'aeroapi'],
  ['opensky-live', 'opensky-live'],
]);

function normalizeRouteSource(value) {
  return SOURCE_ALIASES.get(String(value || '').trim().toLowerCase()) || null;
}

function publicRouteConfidence(source, assessmentStatus = 'unverified') {
  if (assessmentStatus === 'missing' || assessmentStatus === 'rejected') return null;

  const normalizedSource = normalizeRouteSource(source);
  if (normalizedSource === 'opensky-live') {
    return {
      route_basis: 'flight_history',
      route_confidence: 'Flight-history verified',
    };
  }
  if (assessmentStatus === 'plausible') {
    return {
      route_basis: 'live_position',
      route_confidence: 'Fits live position',
    };
  }
  if (normalizedSource) {
    return {
      route_basis: 'schedule',
      route_confidence: 'Scheduled route',
    };
  }
  return {
    route_basis: 'cache',
    route_confidence: 'Cached route',
  };
}

module.exports = {
  normalizeRouteSource,
  publicRouteConfidence,
};
