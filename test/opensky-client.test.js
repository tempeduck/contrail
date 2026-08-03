const test = require('node:test');
const assert = require('node:assert/strict');

const { TOKEN_URL, createOpenSkyClient } = require('../src/lib/opensky-client');

function response(status, payload = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async json() { return payload; },
  };
}

test('OpenSky client stays anonymous when OAuth credentials are absent', async () => {
  const calls = [];
  const client = createOpenSkyClient({
    env: {},
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return response(200);
    },
  });

  await client.request('https://opensky-network.org/api/tracks/all');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.headers.Authorization, undefined);
});

test('OpenSky client exchanges credentials and reuses its bearer token', async () => {
  const calls = [];
  const client = createOpenSkyClient({
    env: { OPENSKY_CLIENT_ID: 'client-id', OPENSKY_CLIENT_SECRET: 'client-secret' },
    now: () => 1_000_000,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url === TOKEN_URL) return response(200, { access_token: 'token-one', expires_in: 1800 });
      return response(200);
    },
  });

  await client.request('https://opensky-network.org/api/flights/aircraft');
  await client.request('https://opensky-network.org/api/tracks/all');

  assert.equal(calls.filter(call => call.url === TOKEN_URL).length, 1);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer token-one');
  assert.equal(calls[2].options.headers.Authorization, 'Bearer token-one');
  assert.match(String(calls[0].options.body), /grant_type=client_credentials/);
  assert.match(String(calls[0].options.body), /client_id=client-id/);
});

test('OpenSky client refreshes once after an authenticated 401', async () => {
  const calls = [];
  let tokenNumber = 0;
  const client = createOpenSkyClient({
    env: { OPENSKY_CLIENT_ID: 'client-id', OPENSKY_CLIENT_SECRET: 'client-secret' },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url === TOKEN_URL) {
        tokenNumber += 1;
        return response(200, { access_token: `token-${tokenNumber}`, expires_in: 1800 });
      }
      return response(options.headers.Authorization === 'Bearer token-1' ? 401 : 200);
    },
  });

  const result = await client.request('https://opensky-network.org/api/tracks/all');
  assert.equal(result.status, 200);
  assert.equal(calls.filter(call => call.url === TOKEN_URL).length, 2);
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer token-2');
});

test('OpenSky client falls back to anonymous access when token exchange fails', async () => {
  const calls = [];
  const client = createOpenSkyClient({
    env: { OPENSKY_CLIENT_ID: 'client-id', OPENSKY_CLIENT_SECRET: 'client-secret' },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return url === TOKEN_URL ? response(503) : response(200);
    },
  });

  const result = await client.request('https://opensky-network.org/api/flights/aircraft');
  assert.equal(result.status, 200);
  assert.equal(calls.at(-1).options.headers.Authorization, undefined);
});
