import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { WIDGETS, refreshWidgets } from '../src/widgets.js';
import { PuraClient } from '../src/pura.js';
import { authenticated, fakeFetch, wallDiffuser } from './helpers.js';

function clientWith(devices) {
  const fetchFn = fakeFetch({
    'v3/accounts/v2/devices': { body: { wall: devices } },
    'stop-all': { body: {} },
  });
  return { client: authenticated(new PuraClient({ fetchFn })), fetchFn };
}

test('the widget content is valid and bound to the diffuser features', async () => {
  const { client } = clientWith([
    wallDiffuser({
      bay1: { code: 'F', fragrance: { name: 'Linen' }, remaining: { percent: 50 }, activeAt: 1 },
    }),
  ]);
  const content = await WIDGETS.diffusers.get(createFakeGladys(), { client });
  assert.deepEqual(validateWidgetContent(content), []);
  const [status, ...rest] = content.components;
  assert.equal(status.items[0].label, 'Living room');
  assert.equal(status.items[0].value.en, 'Diffusing');
  assert.ok(rest.some((c) => c.type === 'value' && c.device_feature?.endsWith('intensity')));
  assert.ok(rest.some((c) => c.type === 'button'));
});

test('an account without diffuser shows a hint instead of an empty widget', async () => {
  const { client } = clientWith([]);
  const content = await WIDGETS.diffusers.get(createFakeGladys(), { client });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the stop button stops every diffuser', async () => {
  const { client, fetchFn } = clientWith([wallDiffuser()]);
  const toast = await WIDGETS.diffusers.action(createFakeGladys(), {
    actionKey: 'stop_all',
    client,
  });
  assert.ok(toast.en);
  assert.equal(fetchFn.calls.filter((c) => c.key.includes('stop-all')).length, 1);
  await assert.rejects(WIDGETS.diffusers.action(createFakeGladys(), { actionKey: 'nope', client }));
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  const seen = [];
  gladys.requestWidgetRefresh = (key) => seen.push(key);
  refreshWidgets(gladys);
  assert.deepEqual(seen, ['diffusers']);
});
