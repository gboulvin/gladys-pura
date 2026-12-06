import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PuraClient,
  activeBay,
  currentIntensity,
  fragranceRemaining,
  nightlight,
} from '../src/pura.js';
import { PuraAuthError } from '../src/cognito.js';
import { authenticated, fakeFetch, wallDiffuser } from './helpers.js';

test('getDevices flattens the account, keeps the model type and skips cars', async () => {
  const fetchFn = fakeFetch({
    'v3/accounts/v2/devices': {
      body: { wall: [wallDiffuser()], car: [{ deviceId: 'CAR1' }], mini: null },
    },
  });
  const client = authenticated(new PuraClient({ email: 'a@b.c', password: 'x', fetchFn }));
  const devices = await client.getDevices();
  assert.deepEqual(Object.keys(devices), ['AA:BB:CC:DD:EE:01']);
  assert.equal(devices['AA:BB:CC:DD:EE:01'].modelType, 'wall');
  assert.equal(fetchFn.calls[0].init.headers.Authorization, 'Bearer id');
});

test('the device list is cached, then refetched after a write', async () => {
  const fetchFn = fakeFetch({
    'v3/accounts/v2/devices': { body: { wall: [wallDiffuser()] } },
    'stop-all': { body: { success: true } },
  });
  const client = authenticated(new PuraClient({ fetchFn }));
  await client.getDevices();
  await client.getDevices();
  assert.equal(fetchFn.calls.length, 1);
  await client.stopAll('AA:BB:CC:DD:EE:01');
  await client.getDevices();
  assert.equal(fetchFn.calls.length, 3);
});

test('a 401 renews the session once and retries', async () => {
  let first = true;
  const fetchFn = fakeFetch({
    'v3/accounts/v2/devices': () => {
      if (first) {
        first = false;
        return { status: 401 };
      }
      return { body: { wall: [] } };
    },
    'cognito-idp': { body: { AuthenticationResult: { IdToken: 'new', ExpiresIn: 3600 } } },
  });
  const client = authenticated(new PuraClient({ fetchFn }));
  await client.getDevices();
  assert.equal(client.tokens.idToken, 'new');
});

test('without credentials the client refuses to sign in', async () => {
  const client = new PuraClient({ fetchFn: fakeFetch({}) });
  await assert.rejects(client.getDevices(), PuraAuthError);
});

test('an API error never leaks the token', async () => {
  const fetchFn = fakeFetch({ 'v3/accounts/v2/devices': { status: 500 } });
  const client = authenticated(new PuraClient({ fetchFn }));
  await assert.rejects(client.getDevices(), { message: 'Pura API answered 500' });
});

test('reading the payload: intensity, active bay, remaining, night light', () => {
  const idle = wallDiffuser();
  assert.equal(activeBay(idle), null);
  assert.equal(currentIntensity(idle), 0);
  const running = wallDiffuser({ bay2: { ...idle.bay2, activeAt: 1 } });
  assert.equal(activeBay(running), 2);
  assert.equal(currentIntensity(running), 3);
  assert.equal(fragranceRemaining(idle, 1), 60);
  // Without a reported percentage it is worked out from the vial's life.
  const worn = {
    bay1: { code: 'X', wearingTime: 3600 * 25, fragrance: { expectedLifeHours: 100 } },
  };
  assert.equal(fragranceRemaining(worn, 1), 75);
  assert.deepEqual(nightlight(idle), { active: false, brightness: 4, color: '1A46FF' });
  assert.equal(nightlight({ modelType: 'plus' }), null);
});

test('a stale timer does not count as diffusing', () => {
  const device = wallDiffuser({ controller: 'timer', bay1: { code: 'A', activeAt: 5 } });
  assert.equal(activeBay(device), null);
});
