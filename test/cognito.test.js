import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIENT_ID,
  USER_POOL_ID,
  buildChallengeResponse,
  cognitoTimestamp,
  padHex,
  refresh,
  signIn,
} from '../src/cognito.js';
import { fakeFetch } from './helpers.js';

test('the pool and client identifiers decode', () => {
  assert.match(USER_POOL_ID, /^us-east-1_/);
  assert.ok(CLIENT_ID.length > 10);
});

test('padHex keeps positive values positive', () => {
  assert.equal(padHex('8'), '08');
  assert.equal(padHex('80'), '0080');
  assert.equal(padHex('7f'), '7f');
  assert.equal(padHex(255n), '00ff');
});

test('the timestamp follows the Cognito format', () => {
  assert.equal(
    cognitoTimestamp(new Date(Date.UTC(2026, 11, 6, 3, 4, 5))),
    'Sun Dec 6 03:04:05 UTC 2026',
  );
});

const challenge = {
  USER_ID_FOR_SRP: 'user-id',
  SALT: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
  SRP_B: '1f'.repeat(64),
  SECRET_BLOCK: Buffer.from('secret').toString('base64'),
};

test('the SRP proof is deterministic and depends on the password', () => {
  const args = { a: 12345n, username: 'u', challenge, date: new Date(0) };
  const one = buildChallengeResponse({ ...args, password: 'right' });
  assert.deepEqual(one, buildChallengeResponse({ ...args, password: 'right' }));
  assert.notEqual(
    one.PASSWORD_CLAIM_SIGNATURE,
    buildChallengeResponse({ ...args, password: 'wrong' }).PASSWORD_CLAIM_SIGNATURE,
  );
  assert.equal(one.USERNAME, 'u');
});

test('signIn runs the two SRP steps and returns the tokens', async () => {
  const fetchFn = fakeFetch({
    'cognito-idp': (init) =>
      init.headers['X-Amz-Target'].endsWith('InitiateAuth')
        ? { body: { ChallengeName: 'PASSWORD_VERIFIER', ChallengeParameters: challenge } }
        : { body: { AuthenticationResult: { IdToken: 'id', RefreshToken: 'r', ExpiresIn: 100 } } },
  });
  const tokens = await signIn(fetchFn, 'a@b.c', 'secret-password');
  assert.equal(tokens.idToken, 'id');
  assert.equal(tokens.refreshToken, 'r');
  assert.equal(fetchFn.calls.length, 2);
  assert.ok(
    !JSON.stringify(fetchFn.calls).includes('secret-password'),
    'the password is never sent',
  );
});

test('a Cognito refusal surfaces its type, never the password', async () => {
  const fetchFn = fakeFetch({
    'cognito-idp': { status: 400, body: { __type: 'com.amazon#NotAuthorizedException' } },
  });
  await assert.rejects(signIn(fetchFn, 'a@b.c', 'pw'), { message: 'NotAuthorizedException' });
});

test('refresh keeps the refresh token Cognito does not resend', async () => {
  const fetchFn = fakeFetch({
    'cognito-idp': { body: { AuthenticationResult: { IdToken: 'n' } } },
  });
  const tokens = await refresh(fetchFn, 'keep');
  assert.equal(tokens.refreshToken, 'keep');
});
