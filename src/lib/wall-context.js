'use strict';

const { haversineKm } = require('./geo');
const ICAO_TO_IATA = require('../data/icao_to_iata.json');

const DEFAULT_MAX_DISTANCE_KM = 40;
let defaultDataset;

function dataset() {
  if (!defaultDataset) defaultDataset = require('../data/wall-places.json');
  return defaultDataset;
}

function routeContext(aircraft = {}, preset = {}) {
  const airportCode = value => {
    const code = String(value || '').toUpperCase();
    return ICAO_TO_IATA[code] || code;
  };
  const anchors = new Set((preset.airports || []).map(airportCode));
  const origin = airportCode(aircraft.origin);
  const destination = airportCode(aircraft.destination);
  if (!anchors.size || !origin || !destination) return null;
  if (anchors.has(destination)) return 'arriving';
  if (anchors.has(origin)) return 'departing';
  return 'passing';
}

function remainingContext(aircraft = {}, now = Date.now()) {
  const distance = Number(aircraft.dest_dist_km);
  const speedKnots = Number(aircraft.gs);
  if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(speedKnots) || speedKnots < 60) return null;
  const minutes = Math.max(0, Math.round(distance / (speedKnots * 1.852) * 60));
  return {
    remaining_distance_km: Math.round(distance),
    estimated_minutes_remaining: minutes,
    estimated_arrival_at: new Date(Number(now) + minutes * 60_000).toISOString(),
    estimate_source: 'current-ground-speed'
  };
}

function longitudeCell(value) {
  let lon = value;
  while (lon < -180) lon += 360;
  while (lon >= 180) lon -= 360;
  return Math.floor(lon);
}

function nearestPlace(lat, lon, options = {}) {
  lat = Number(lat); lon = Number(lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const source = options.dataset || dataset();
  const maxDistanceKm = Number(options.maxDistanceKm) || DEFAULT_MAX_DISTANCE_KM;
  const latRadius = Math.ceil(maxDistanceKm / 110.574) + 1;
  const cosLat = Math.max(0.02, Math.cos(lat * Math.PI / 180));
  const lonRadius = Math.min(180, Math.ceil(maxDistanceKm / (111.320 * cosLat)) + 1);
  const baseLat = Math.floor(lat), baseLon = Math.floor(lon);
  let nearest = null;

  for (let y = baseLat - latRadius; y <= baseLat + latRadius; y++) {
    if (y < -90 || y > 89) continue;
    for (let x = baseLon - lonRadius; x <= baseLon + lonRadius; x++) {
      const rows = source.cells?.[`${y},${longitudeCell(x)}`] || [];
      for (const row of rows) {
        const distanceKm = haversineKm(lat, lon, row[0], row[1]);
        if (distanceKm <= maxDistanceKm && (!nearest || distanceKm < nearest.distance_km ||
          (distanceKm === nearest.distance_km && Number(row[5] || 0) > nearest.population))) {
          nearest = { name: row[2], region: row[3] || null, country: row[4] || null,
            population: Number(row[5] || 0), distance_km: distanceKm };
        }
      }
    }
  }
  if (!nearest) return null;
  const qualifier = nearest.region || nearest.country;
  return { label: `Near ${nearest.name}${qualifier ? `, ${qualifier}` : ''}`, distance_km: nearest.distance_km };
}

function aircraftContext(aircraft = {}, preset = {}, options = {}) {
  const context = {};
  const relationship = routeContext(aircraft, preset);
  if (relationship) context.route_context = relationship;
  Object.assign(context, remainingContext(aircraft, options.now) || {});
  const place = nearestPlace(aircraft.lat, aircraft.lon, options);
  if (place) context.nearby_place = place.label;
  return Object.keys(context).length ? context : null;
}

module.exports = { DEFAULT_MAX_DISTANCE_KM, routeContext, remainingContext, nearestPlace, aircraftContext };
