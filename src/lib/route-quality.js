const { haversineKm, routeOnPath } = require('./geo');

function normalizedPart(value) {
  return String(value || '').trim().toUpperCase();
}

function routeRejectionKey(callsign, hex, route) {
  return [
    normalizedPart(callsign),
    normalizedPart(hex),
    normalizedPart(route?.origin),
    normalizedPart(route?.destination),
  ].join('|');
}

function assessLiveRoute(route, aircraft, maxDetourKm) {
  if (!route?.origin || !route?.destination) {
    return { status: 'missing', route: null, detourKm: null };
  }

  const positioned = aircraft?.lat != null && aircraft?.lon != null;
  const coordinated = route.origin_lat != null && route.origin_lon != null
    && route.dest_lat != null && route.dest_lon != null;
  if (!positioned || !coordinated) {
    return { status: 'unverified', route, detourKm: null };
  }

  const coords = {
    oLat: route.origin_lat,
    oLon: route.origin_lon,
    dLat: route.dest_lat,
    dLon: route.dest_lon,
  };
  const plausible = routeOnPath(
    route.origin,
    route.destination,
    aircraft.lat,
    aircraft.lon,
    coords,
    maxDetourKm,
  );
  const direct = haversineKm(route.origin_lat, route.origin_lon, route.dest_lat, route.dest_lon);
  const travelled = haversineKm(route.origin_lat, route.origin_lon, aircraft.lat, aircraft.lon)
    + haversineKm(aircraft.lat, aircraft.lon, route.dest_lat, route.dest_lon);
  const detourKm = Math.max(0, travelled - direct);

  return {
    status: plausible ? 'plausible' : 'rejected',
    route: plausible ? route : null,
    detourKm,
  };
}

class RouteRejectionRegistry {
  constructor({ ttlMs, maxEntries, now = () => Date.now() }) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.now = now;
    this.entries = new Map();
  }

  has(callsign, hex, route) {
    const key = routeRejectionKey(callsign, hex, route);
    const timestamp = this.entries.get(key);
    if (timestamp == null) return false;
    if (this.now() - timestamp >= this.ttlMs) {
      this.entries.delete(key);
      return false;
    }
    return true;
  }

  reject(callsign, hex, route) {
    const key = routeRejectionKey(callsign, hex, route);
    if (this.has(callsign, hex, route)) return false;
    while (this.entries.size >= this.maxEntries) {
      this.entries.delete(this.entries.keys().next().value);
    }
    this.entries.set(key, this.now());
    return true;
  }
}

module.exports = {
  assessLiveRoute,
  routeRejectionKey,
  RouteRejectionRegistry,
};
