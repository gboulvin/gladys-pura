import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, handleSetValue, pollDevice } from '../src/devices/index.js';
import { REFILL_LOW_TRIGGER, resetRefillMemory } from '../src/devices/diffuser.js';
import { PuraClient } from '../src/pura.js';
import { normalizeConfig } from '../src/config.js';
import { authenticated, fakeFetch, wallDiffuser } from './helpers.js';

const config = normalizeConfig({ email: 'a@b.c', password: 'x' });

function setup(device = wallDiffuser(), extraRoutes = {}) {
  const fetchFn = fakeFetch({
    'v3/accounts/v2/devices': () => ({ body: { wall: [device] } }),
    'always-on': { body: { success: true } },
    'v2/intensity': { body: { ok: true } },
    'stop-all': { body: { success: true } },
    nightlight: { body: { ok: true } },
    ...extraRoutes,
  });
  const client = authenticated(new PuraClient({ fetchFn }));
  return { gladys: createFakeGladys(), client, fetchFn };
}

const featureOf = (published, name) => published.features.find((f) => f.name === name);
const send = (fetchFn, fragment) => fetchFn.calls.filter((c) => c.key.includes(fragment));

test('discovery: one device per diffuser, accepted by Gladys', async () => {
  const { gladys, client } = setup();
  const devices = await buildDiscoveredDevices(gladys, client);
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  const [device] = devices;
  assert.equal(device.name, 'Living room');
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.deepEqual(
    device.features.map((f) => f.name),
    [
      'Diffusion',
      'Intensity',
      'Night light',
      'Night light brightness',
      'Refill level, slot 1',
      'Refill level, slot 2',
    ],
  );
});

test('every feature carries the columns Gladys needs to create it', async () => {
  const { gladys, client } = setup();
  for (const device of await buildDiscoveredDevices(gladys, client)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(feature.name, `${where}: name`);
      assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max), `${where}: range`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('the external id comes from the MAC, not from the name', async () => {
  const a = setup();
  const b = setup(wallDiffuser({ displayName: { name: 'Renamed' } }));
  const [one] = await buildDiscoveredDevices(a.gladys, a.client);
  const [two] = await buildDiscoveredDevices(b.gladys, b.client);
  assert.equal(one.external_id, two.external_id);
  assert.ok(!one.external_id.includes(':AA'), 'separators are stripped');
});

test('a diffuser without night light or vial gets neither feature', async () => {
  const bare = wallDiffuser({ deviceDefaults: {}, bay2: null });
  const { gladys, client } = setup(bare);
  const [device] = await buildDiscoveredDevices(gladys, client);
  assert.equal(featureOf(device, 'Night light'), undefined);
  assert.equal(featureOf(device, 'Refill level, slot 2'), undefined);
  assert.ok(featureOf(device, 'Refill level, slot 1'));
});

test('poll publishes the states of the diffuser', async () => {
  const { gladys, client } = setup(
    wallDiffuser({ bay1: { code: 'F', remaining: { percent: 60 }, activeAt: 1 } }),
  );
  const [device] = await buildDiscoveredDevices(gladys, client);
  assert.ok(await pollDevice(gladys, client, device, config));
  const byName = Object.fromEntries(
    gladys.fake.states.map((s) => [s.device_feature_external_id.split(':').pop(), s.state]),
  );
  assert.equal(byName.diffusion, 1);
  assert.equal(byName.intensity, 5);
  assert.equal(byName['refill-bay1'], 60);
  assert.equal(byName.nightlight, 0);
});

test('setting the intensity of an idle diffuser starts its first vial', async () => {
  const { gladys, client, fetchFn } = setup();
  const [device] = await buildDiscoveredDevices(gladys, client);
  await handleSetValue(gladys, client, device, featureOf(device, 'Intensity'), 7);
  assert.equal(send(fetchFn, 'always-on')[0].body.bay, 1);
  assert.deepEqual(send(fetchFn, 'v2/intensity')[0].body, {
    bay: 1,
    controller: 'default',
    intensity: 7,
  });
});

test('intensity 0 and diffusion off both stop the diffuser', async () => {
  const { gladys, client, fetchFn } = setup();
  const [device] = await buildDiscoveredDevices(gladys, client);
  await handleSetValue(gladys, client, device, featureOf(device, 'Intensity'), 0);
  await handleSetValue(gladys, client, device, featureOf(device, 'Diffusion'), 0);
  assert.equal(send(fetchFn, 'stop-all').length, 2);
});

test('the night light keeps its colour when switched or dimmed', async () => {
  const { gladys, client, fetchFn } = setup();
  const [device] = await buildDiscoveredDevices(gladys, client);
  await handleSetValue(gladys, client, device, featureOf(device, 'Night light'), 1);
  assert.deepEqual(send(fetchFn, 'nightlight')[0].body, {
    active: true,
    brightness: 4,
    color: '1A46FF',
    controller: 'default',
  });
  await handleSetValue(gladys, client, device, featureOf(device, 'Night light brightness'), 9);
  assert.equal(send(fetchFn, 'nightlight')[1].body.brightness, 9);
});

test('a read-only feature or an unknown diffuser is refused', async () => {
  const { gladys, client } = setup();
  const [device] = await buildDiscoveredDevices(gladys, client);
  await assert.rejects(
    handleSetValue(gladys, client, device, featureOf(device, 'Refill level, slot 1'), 1),
    /Read-only/,
  );
  await assert.rejects(
    handleSetValue(
      gladys,
      client,
      { external_id: 'pura:unknown' },
      featureOf(device, 'Diffusion'),
      1,
    ),
    /Unknown diffuser/,
  );
});

test('refill_low fires once, when a vial crosses the threshold', async () => {
  resetRefillMemory();
  let percent = 40;
  const { gladys, client } = setup(undefined, {
    'v3/accounts/v2/devices': () => ({
      body: {
        wall: [
          wallDiffuser({
            bay1: { code: 'F', fragrance: { name: 'Linen' }, remaining: { percent } },
          }),
        ],
      },
    }),
  });
  const [device] = await buildDiscoveredDevices(gladys, client);
  const poll = async (value) => {
    percent = value;
    client.cache = null;
    await pollDevice(gladys, client, device, config);
  };
  await poll(30); // first reading, above the threshold
  await poll(14); // crosses 15
  await poll(10); // already low: no new event
  const events = gladys.fake.sceneEvents.filter((e) => e.key === REFILL_LOW_TRIGGER);
  assert.equal(events.length, 1);
  assert.equal(events[0].data.remaining, 14);
  assert.equal(events[0].data.fragrance, 'Linen');
  assert.equal(events[0].data.bay, 1);
  assert.equal(events[0].data.device, device.external_id);
});
