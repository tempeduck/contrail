const fetch = require('node-fetch');

const TOKEN_URL = 'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';
const TOKEN_MARGIN_MS = 60_000;
const TOKEN_FAILURE_COOLDOWN_MS = 60_000;

function createOpenSkyClient({
  fetchImpl = fetch,
  env = process.env,
  now = () => Date.now(),
} = {}) {
  let token = null;
  let tokenExpiresAt = 0;
  let tokenPromise = null;
  let tokenRetryAfter = 0;

  function hasCredentials() {
    return Boolean(env.OPENSKY_CLIENT_ID && env.OPENSKY_CLIENT_SECRET);
  }

  function clearToken() {
    token = null;
    tokenExpiresAt = 0;
  }

  async function requestToken() {
    if (!hasCredentials()) return null;
    if (token && now() < tokenExpiresAt - TOKEN_MARGIN_MS) return token;
    if (now() < tokenRetryAfter) return null;
    if (tokenPromise) return tokenPromise;

    tokenPromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const body = new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: env.OPENSKY_CLIENT_ID,
          client_secret: env.OPENSKY_CLIENT_SECRET,
        });
        const response = await fetchImpl(TOKEN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.body && typeof response.body.resume === 'function') response.body.resume();
          tokenRetryAfter = now() + TOKEN_FAILURE_COOLDOWN_MS;
          return null;
        }
        const payload = await response.json();
        if (!payload || typeof payload.access_token !== 'string' || !payload.access_token) {
          tokenRetryAfter = now() + TOKEN_FAILURE_COOLDOWN_MS;
          return null;
        }
        const expiresIn = Number.isFinite(Number(payload.expires_in))
          ? Math.max(60, Number(payload.expires_in))
          : 1800;
        token = payload.access_token;
        tokenExpiresAt = now() + expiresIn * 1000;
        tokenRetryAfter = 0;
        return token;
      } catch {
        tokenRetryAfter = now() + TOKEN_FAILURE_COOLDOWN_MS;
        return null;
      } finally {
        clearTimeout(timeout);
        tokenPromise = null;
      }
    })();

    return tokenPromise;
  }

  async function request(url, options = {}) {
    const accessToken = await requestToken();
    const headers = { ...(options.headers || {}) };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    let response = await fetchImpl(url, { ...options, headers });
    if (response.status !== 401 || !accessToken || !hasCredentials()) return response;

    if (response.body && typeof response.body.resume === 'function') response.body.resume();
    clearToken();
    const refreshedToken = await requestToken();
    if (!refreshedToken) return response;
    return fetchImpl(url, {
      ...options,
      headers: { ...(options.headers || {}), Authorization: `Bearer ${refreshedToken}` },
    });
  }

  return { request, hasCredentials };
}

const defaultClient = createOpenSkyClient();

module.exports = {
  TOKEN_URL,
  createOpenSkyClient,
  openSkyRequest: defaultClient.request,
  hasOpenSkyCredentials: defaultClient.hasCredentials,
};
