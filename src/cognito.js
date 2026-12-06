// -----------------------------------------------------------------------------
// AWS Cognito sign-in (SRP), written with node:crypto: the SDK must stay the
// only runtime dependency. Pura authenticates its users with a Cognito user
// pool; the API then expects the ID token in the Authorization header.
//
// Only the calls Pura needs: SRP_A/PASSWORD_VERIFIER, and the token refresh.
// -----------------------------------------------------------------------------

import { createHash, createHmac, randomBytes } from 'node:crypto';

// Public identifiers of Pura's mobile app (same values as the pypura library).
export const USER_POOL_ID = Buffer.from('dXMtZWFzdC0xX0xhQjcxOGhZdg==', 'base64').toString();
export const CLIENT_ID = Buffer.from('NGlla3ViYXQwamI1aWxqZmJhYWxzaXFmOWo=', 'base64').toString();
const REGION = USER_POOL_ID.split('_')[0];
const POOL_NAME = USER_POOL_ID.split('_')[1];
const ENDPOINT = `https://cognito-idp.${REGION}.amazonaws.com/`;

const N = BigInt(
  '0xFFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DD' +
    'EF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED' +
    'EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F' +
    '83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B' +
    'E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA0510' +
    '15728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7' +
    'ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200C' +
    'BBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF',
);
const G = 2n;

const sha256 = (buf) => createHash('sha256').update(buf).digest();
const toHex = (n) => n.toString(16);
const fromHex = (s) => BigInt(`0x${s}`);

// Hex of a number padded like the Cognito JS reference: even length, and a
// leading 00 when the top bit is set (so the value stays positive).
export function padHex(value) {
  let hex = typeof value === 'bigint' ? toHex(value) : value;
  if (hex.length % 2 === 1) hex = `0${hex}`;
  else if ('89abcdefABCDEF'.includes(hex[0])) hex = `00${hex}`;
  return hex;
}

function modPow(base, exp, mod) {
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

const K = fromHex(sha256(Buffer.from(`00${toHex(N)}0${toHex(G)}`, 'hex')).toString('hex'));

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Timestamp in the format Cognito signs, e.g. "Tue Dec 6 23:42:01 UTC 2026". */
export function cognitoTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${WEEKDAYS[date.getUTCDay()]} ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} ` +
    `UTC ${date.getUTCFullYear()}`
  );
}

/**
 * Compute the SRP client proof for a Cognito challenge. Pure, so it is tested
 * with fixed values (`a` and `date`).
 */
export function buildChallengeResponse({ a, username, password, challenge, date = new Date() }) {
  const bigA = modPow(G, a, N);
  const bigB = fromHex(challenge.SRP_B);
  const userId = challenge.USER_ID_FOR_SRP;
  const u = fromHex(sha256(Buffer.from(padHex(bigA) + padHex(bigB), 'hex')).toString('hex'));
  if (u === 0n || bigB % N === 0n) throw new Error('Invalid SRP challenge');
  const inner = sha256(Buffer.from(`${POOL_NAME}${userId}:${password}`)).toString('hex');
  const x = fromHex(sha256(Buffer.from(padHex(challenge.SALT) + inner, 'hex')).toString('hex'));
  const s = modPow(bigB - K * modPow(G, x, N), a + u * x, N);
  const prk = createHmac('sha256', Buffer.from(padHex(u), 'hex'))
    .update(Buffer.from(padHex(s), 'hex'))
    .digest();
  const hkdf = createHmac('sha256', prk)
    .update(Buffer.concat([Buffer.from('Caldera Derived Key'), Buffer.from([1])]))
    .digest()
    .subarray(0, 16);
  const timestamp = cognitoTimestamp(date);
  const signature = createHmac('sha256', hkdf)
    .update(
      Buffer.concat([
        Buffer.from(POOL_NAME),
        Buffer.from(userId),
        Buffer.from(challenge.SECRET_BLOCK, 'base64'),
        Buffer.from(timestamp),
      ]),
    )
    .digest('base64');
  return {
    TIMESTAMP: timestamp,
    USERNAME: challenge.USERNAME ?? username,
    PASSWORD_CLAIM_SECRET_BLOCK: challenge.SECRET_BLOCK,
    PASSWORD_CLAIM_SIGNATURE: signature,
  };
}

export class PuraAuthError extends Error {}

async function cognito(fetchFn, target, body) {
  const response = await fetchFn(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const type = String(data.__type ?? '')
      .split('#')
      .pop();
    // Never echo the password; the Cognito error type is enough.
    throw new PuraAuthError(type || `Cognito answered ${response.status}`);
  }
  return data;
}

const tokensOf = (result, previousRefresh) => ({
  idToken: result.IdToken,
  refreshToken: result.RefreshToken ?? previousRefresh,
  expiresAt: Date.now() + (result.ExpiresIn ?? 3600) * 1000,
});

/** Sign in with the e-mail and the password: resolves the tokens. */
export async function signIn(fetchFn, username, password) {
  const a = fromHex(randomBytes(128).toString('hex')) % N;
  const publicA = toHex(modPow(G, a, N));
  const init = await cognito(fetchFn, 'InitiateAuth', {
    AuthFlow: 'USER_SRP_AUTH',
    ClientId: CLIENT_ID,
    AuthParameters: { USERNAME: username, SRP_A: publicA },
  });
  if (init.ChallengeName !== 'PASSWORD_VERIFIER') {
    throw new PuraAuthError(`Unexpected challenge ${init.ChallengeName}`);
  }
  const responses = buildChallengeResponse({
    a,
    username,
    password,
    challenge: init.ChallengeParameters,
  });
  const done = await cognito(fetchFn, 'RespondToAuthChallenge', {
    ChallengeName: 'PASSWORD_VERIFIER',
    ClientId: CLIENT_ID,
    ChallengeResponses: responses,
  });
  if (!done.AuthenticationResult) throw new PuraAuthError('No tokens received');
  return tokensOf(done.AuthenticationResult);
}

/** Renew the ID token from the refresh token. */
export async function refresh(fetchFn, refreshToken) {
  const data = await cognito(fetchFn, 'InitiateAuth', {
    AuthFlow: 'REFRESH_TOKEN_AUTH',
    ClientId: CLIENT_ID,
    AuthParameters: { REFRESH_TOKEN: refreshToken },
  });
  return tokensOf(data.AuthenticationResult, refreshToken);
}
