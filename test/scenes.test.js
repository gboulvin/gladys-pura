import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { PuraClient } from '../src/pura.js';
import { REFILL_LOW_TRIGGER, resetRefillMemory } from '../src/devices/diffuser.js';
import { pollDevice } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';
import { authenticated, fakeFetch, wallDiffuser } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

async function setup(device = wallDiffuser()) {
  const fetchFn = fakeFetch({
    'v3/accounts/v2/devices': () => ({ body: { wall: [device] } }),
    'always-on': { body: {} },
    'v2/intensity': { body: { ok: true } },
    'stop-all': { body: {} },
    nightlight: { body: { ok: true } },
  });
  const client = authenticated(new PuraClient({ fetchFn }));
  const gladys = createFakeGladys();
  const [published] = await buildDiscoveredDevices(gladys, client);
  return { gladys, client, fetchFn, device: published.external_id };
}

test('set_intensity starts the diffuser and reports success', async () => {
  const { gladys, client, fetchFn, device } = await setup();
  const out = await SCENE_ACTIONS.set_intensity(gladys, {
    fields: { device, intensity: 8 },
    client,
  });
  assert.deepEqual(out, { success: true });
  assert.ok(fetchFn.calls.some((c) => c.key.includes('v2/intensity') && c.body.intensity === 8));
});

test('set_intensity rejects a value out of range', async () => {
  const { gladys, client, device } = await setup();
  await assert.rejects(
    SCENE_ACTIONS.set_intensity(gladys, { fields: { device, intensity: 11 }, client }),
  );
});

test('set_intensity reports no success when no vial is loaded', async () => {
  const { gladys, client, device } = await setup(wallDiffuser({ bay1: null, bay2: null }));
  const out = await SCENE_ACTIONS.set_intensity(gladys, {
    fields: { device, intensity: 4 },
    client,
  });
  assert.deepEqual(out, { success: false });
});

test('stop_diffusion stops the diffuser', async () => {
  const { gladys, client, fetchFn, device } = await setup();
  assert.deepEqual(await SCENE_ACTIONS.stop_diffusion(gladys, { fields: { device }, client }), {
    success: true,
  });
  assert.ok(fetchFn.calls.some((c) => c.key.includes('stop-all')));
});

test('set_nightlight switches the light, with an optional brightness', async () => {
  const { gladys, client, fetchFn, device } = await setup();
  await SCENE_ACTIONS.set_nightlight(gladys, {
    fields: { device, state: 'off', brightness: 6 },
    client,
  });
  const call = fetchFn.calls.find((c) => c.key.includes('nightlight'));
  assert.equal(call.body.active, false);
  assert.equal(call.body.brightness, 6);
  await assert.rejects(
    SCENE_ACTIONS.set_nightlight(gladys, {
      fields: { device, state: 'on', brightness: 0 },
      client,
    }),
  );
});

test('every action returns only declared outputs and declares a device field', async () => {
  for (const key of keysOf(manifest.scene_actions)) {
    const declaration = manifest.scene_actions.find((a) => a.key === key);
    assert.ok(keysOf(declaration.fields).includes('device'), `${key}: device field`);
    assert.deepEqual(keysOf(declaration.outputs), ['success']);
  }
});

test('refill_low data only carries keys the trigger declares', async () => {
  resetRefillMemory();
  let percent = 30;
  const device = () =>
    wallDiffuser({ bay1: { code: 'F', fragrance: { name: 'Linen' }, remaining: { percent } } });
  const fetchFn = fakeFetch({ 'v3/accounts/v2/devices': () => ({ body: { wall: [device()] } }) });
  const client = authenticated(new PuraClient({ fetchFn }));
  const gladys = createFakeGladys();
  const [published] = await buildDiscoveredDevices(gladys, client);
  const config = normalizeConfig();
  await pollDevice(gladys, client, published, config);
  percent = 5;
  client.cache = null;
  await pollDevice(gladys, client, published, config);
  const [{ key, data }] = gladys.fake.sceneEvents;
  assert.equal(key, REFILL_LOW_TRIGGER);
  const trigger = manifest.scene_triggers.find((t) => t.key === key);
  const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
  for (const [name, value] of Object.entries(data)) {
    assert.ok(declared.includes(name), `data.${name} is not declared, the core would drop it`);
    assert.ok(value === null || typeof value !== 'object');
  }
});
