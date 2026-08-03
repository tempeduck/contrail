'use strict';

const EARTH_KM = 6371.0088;

function radians(deg) { return deg * Math.PI / 180; }

function distanceKm(a, b) {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const lat1 = radians(a.lat), lat2 = radians(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Ray-casting with longitude as X and latitude as Y. Suitable for the small,
// non-antimeridian local geofences accepted by wall-settings validation.
function pointInPolygon(point, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].lon, yi = points[i].lat;
    const xj = points[j].lon, yj = points[j].lat;
    const crosses = ((yi > point.lat) !== (yj > point.lat)) &&
      (point.lon < (xj - xi) * (point.lat - yi) / (yj - yi) + xi);
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointInArea(point, area, station) {
  if (!point || point.lat == null || point.lon == null || !area) return false;
  if (area.type === 'receiver') {
    if (!station || station.lat == null || station.lon == null) return false;
    return distanceKm(point, station) <= area.radius_nm * 1.852;
  }
  if (area.type === 'circle') {
    return distanceKm(point, area.center) <= area.radius_nm * 1.852;
  }
  if (area.type === 'polygon') return pointInPolygon(point, area.points);
  return false;
}

module.exports = { distanceKm, pointInPolygon, pointInArea };
