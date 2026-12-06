// Shared fixtures: a Pura account payload and a fake `fetch` (no network).
export const NOW = 1_800_000_000; // seconds

export function wallDiffuser(overrides = {}) {
  return {
    deviceId: 'AA:BB:CC:DD:EE:01',
    modelType: 'wall',
    displayName: { name: 'Living room' },
    controller: 'default',
    diffusionMode: 'standard',
    deviceDefaults: {
      bay1Intensity: 5,
      bay2Intensity: 3,
      nightlight: { active: false, brightness: 4, color: '1A46FF' },
    },
    bay1: { code: 'FZYC', fragrance: { name: 'Fresh Linen' }, remaining: { percent: 60 } },
    bay2: { code: 'ABCD', fragrance: { name: 'Vanilla' }, remaining: { percent: 20 } },
    ...overrides,
  };
}

/** Records the calls and answers the Pura endpoints from a routing table. */
export function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url)}`;
    calls.push({ key, init, body: init.body ? JSON.parse(init.body) : undefined });
    const route = Object.entries(routes).find(([pattern]) => key.includes(pattern));
    if (!route) return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    const [, answer] = route;
    const { status = 200, body = {} } = typeof answer === 'function' ? answer(init) : answer;
    return {
      ok: status < 400,
      status,
      json: async () => body,
      text: async () => (body === '' ? '' : JSON.stringify(body)),
    };
  };
  fn.calls = calls;
  return fn;
}

/** A client already holding valid tokens, so tests skip the Cognito sign-in. */
export function authenticated(client) {
  client.tokens = { idToken: 'id', refreshToken: 'refresh', expiresAt: Date.now() + 3_600_000 };
  return client;
}
