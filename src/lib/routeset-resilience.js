const DEFAULT_DELAYS_MS = [60_000, 120_000, 300_000, 900_000, 1_800_000];

class RoutesetCircuitBreaker {
  constructor({ delaysMs = DEFAULT_DELAYS_MS, now = () => Date.now() } = {}) {
    this.delaysMs = delaysMs;
    this.now = now;
    this.failures = 0;
    this.retryAt = 0;
    this.extendedLogged = false;
  }

  canAttempt() {
    return this.failures === 0 || this.now() >= this.retryAt;
  }

  recordFailure() {
    const wasHealthy = this.failures === 0;
    this.failures += 1;
    const delayIndex = Math.min(this.failures - 1, this.delaysMs.length - 1);
    this.retryAt = this.now() + this.delaysMs[delayIndex];
    const extended = delayIndex === this.delaysMs.length - 1 && !this.extendedLogged;
    if (extended) this.extendedLogged = true;
    return { wasHealthy, extended, delayMs: this.delaysMs[delayIndex] };
  }

  recordSuccess() {
    const recovered = this.failures > 0;
    this.failures = 0;
    this.retryAt = 0;
    this.extendedLogged = false;
    return { recovered };
  }

  status() {
    return {
      failures: this.failures,
      retryAt: this.retryAt,
      delayMs: Math.max(0, this.retryAt - this.now()),
    };
  }
}

function classifyRoutesetPayload(validPlanes, payload, parseEntry) {
  if (!Array.isArray(payload) || payload.length !== validPlanes.length) {
    return {
      authoritative: false,
      routes: new Map(),
      confirmedUnknown: new Set(),
      failureKind: 'malformed_payload',
    };
  }

  const routes = new Map();
  const confirmedUnknown = new Set();
  payload.forEach((entry, index) => {
    const requested = String(validPlanes[index]?.callsign || '').trim().toUpperCase();
    const rec = parseEntry(entry);
    const returned = String(entry?.callsign || requested).trim().toUpperCase();
    if (rec && returned) routes.set(returned, rec);
    else if (requested) confirmedUnknown.add(requested);
  });

  return { authoritative: true, routes, confirmedUnknown, failureKind: null };
}

module.exports = {
  DEFAULT_DELAYS_MS,
  RoutesetCircuitBreaker,
  classifyRoutesetPayload,
};
