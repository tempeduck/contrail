const test = require('node:test');
const assert = require('node:assert/strict');

const {
  RoutesetCircuitBreaker,
  classifyRoutesetPayload,
} = require('../src/lib/routeset-resilience');

test('authoritative payload preserves routes and explicit unknown callsigns', () => {
  const planes = [{ callsign: 'UAL1' }, { callsign: 'N123AB' }];
  const payload = [{ callsign: 'UAL1', route: true }, null];
  const result = classifyRoutesetPayload(planes, payload, entry => entry?.route ? { origin: 'ORD', destination: 'LAX' } : null);
  assert.equal(result.authoritative, true);
  assert.deepEqual(result.routes.get('UAL1'), { origin: 'ORD', destination: 'LAX' });
  assert.equal(result.confirmedUnknown.has('N123AB'), true);
});

test('malformed payload is not authoritative and confirms no negatives', () => {
  const result = classifyRoutesetPayload(
    [{ callsign: 'UAL1' }, { callsign: 'AAL2' }],
    [{ callsign: 'UAL1' }],
    () => ({ origin: 'ORD', destination: 'LAX' }),
  );
  assert.equal(result.authoritative, false);
  assert.equal(result.failureKind, 'malformed_payload');
  assert.equal(result.confirmedUnknown.size, 0);
});

test('circuit breaker progresses through bounded delays and half-open probes', () => {
  let now = 1_000;
  const breaker = new RoutesetCircuitBreaker({ delaysMs: [10, 20, 50], now: () => now });
  assert.equal(breaker.canAttempt(), true);
  assert.deepEqual(breaker.recordFailure(), { wasHealthy: true, extended: false, delayMs: 10 });
  assert.equal(breaker.canAttempt(), false);
  now += 10;
  assert.equal(breaker.canAttempt(), true);
  assert.deepEqual(breaker.recordFailure(), { wasHealthy: false, extended: false, delayMs: 20 });
  now += 20;
  assert.deepEqual(breaker.recordFailure(), { wasHealthy: false, extended: true, delayMs: 50 });
  now += 50;
  assert.deepEqual(breaker.recordFailure(), { wasHealthy: false, extended: false, delayMs: 50 });
});

test('successful half-open probe resets the circuit immediately', () => {
  let now = 10;
  const breaker = new RoutesetCircuitBreaker({ delaysMs: [10], now: () => now });
  breaker.recordFailure();
  now += 10;
  assert.equal(breaker.canAttempt(), true);
  assert.deepEqual(breaker.recordSuccess(), { recovered: true });
  assert.equal(breaker.canAttempt(), true);
  assert.deepEqual(breaker.status(), { failures: 0, retryAt: 0, delayMs: 0 });
});
