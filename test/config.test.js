import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig } from '../src/config.js';

test('normalizeConfig applies the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig trims the e-mail, coerces and bounds the threshold', () => {
  assert.equal(normalizeConfig({ email: ' a@b.c ' }).email, 'a@b.c');
  assert.equal(normalizeConfig({ low_refill_threshold: '25' }).low_refill_threshold, 25);
  assert.equal(normalizeConfig({ low_refill_threshold: 500 }).low_refill_threshold, 90);
  assert.equal(normalizeConfig({ low_refill_threshold: 'x' }).low_refill_threshold, 15);
});
