// -----------------------------------------------------------------------------
// Pura cloud client (https://trypura.io/mobile/api/, the API of the Pura app).
// There is no local API: the diffusers are only reachable through the cloud.
//
// Only what the integration needs: list the diffusers, set the intensity,
// stop, turn the night light on/off. `fetch` is injected so tests never touch
// the network.
// -----------------------------------------------------------------------------

import { PuraAuthError, refresh, signIn } from './cognito.js';

export const BASE_URL = 'https://trypura.io/mobile/api/';
export const BAYS = [1, 2];
// The API accepts 1 to 10.
export const INTENSITY_MIN = 1;
export const INTENSITY_MAX = 10;
// Devices cached this long: one poll per diffuser must not mean one request each.
const DEVICES_TTL_MS = 15_000;

export class PuraClient {
  constructor({ email, password, fetchFn = globalThis.fetch, now = Date.now } = {}) {
    this.email = email;
    this.password = password;
    this.fetchFn = fetchFn;
    this.now = now;
    this.tokens = null;
    this.cache = null;
  }

  isConfigured() {
    return Boolean(this.email && this.password);
  }

  async #token() {
    const t = this.tokens;
    if (t && t.expiresAt - this.now() > 60_000) return t.idToken;
    if (t?.refreshToken) {
      try {
        this.tokens = await refresh(this.fetchFn, t.refreshToken);
        return this.tokens.idToken;
      } catch {
        // Refresh token expired or revoked: sign in again below.
      }
    }
    if (!this.isConfigured()) throw new PuraAuthError('Missing e-mail or password');
    this.tokens = await signIn(this.fetchFn, this.email, this.password);
    return this.tokens.idToken;
  }

  async #request(method, path, body, retried = false) {
    const response = await this.fetchFn(new URL(path, BASE_URL), {
      method,
      headers: {
        Authorization: `Bearer ${await this.#token()}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401 && !retried) {
      this.tokens = { ...this.tokens, expiresAt: 0 };
      return this.#request(method, path, body, true);
    }
    if (!response.ok) throw new Error(`Pura API answered ${response.status}`);
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  }

  /** Diffusers keyed by device id, each with its `modelType`. Cars are ignored. */
  async getDevices({ force = false } = {}) {
    if (!force && this.cache && this.now() - this.cache.at < DEVICES_TTL_MS) {
      return this.cache.devices;
    }
    const data = await this.#request('GET', 'v3/accounts/v2/devices');
    const devices = {};
    for (const [modelType, list] of Object.entries(data)) {
      if (modelType === 'car') continue;
      for (const device of Array.isArray(list) ? list : []) {
        if (device?.deviceId) devices[device.deviceId] = { ...device, modelType };
      }
    }
    this.cache = { at: this.now(), devices };
    return devices;
  }

  #changed() {
    this.cache = null;
  }

  async setIntensity(deviceId, { bay, intensity, controller = 'default' }) {
    await this.#request('PUT', `v3/devices/${deviceId}/v2/intensity`, {
      bay,
      controller,
      intensity,
    });
    this.#changed();
  }

  async setAlwaysOn(deviceId, bay) {
    await this.#request('POST', `v3/devices/${deviceId}/always-on`, { bay });
    this.#changed();
  }

  async stopAll(deviceId) {
    await this.#request('POST', `devices/${deviceId}/stop-all`);
    this.#changed();
  }

  async setNightlight(deviceId, { active, brightness, color, controller = 'default' }) {
    await this.#request('POST', `v3/devices/${deviceId}/nightlight`, {
      active,
      brightness,
      color,
      controller,
    });
    this.#changed();
  }
}

// --- Reading the device payload (ported from pypura.utils / ha-pura) ----------

const bayOf = (device, bay) => device?.[`bay${bay}`] ?? null;

export function hasFragrance(device, bay) {
  return Boolean(bayOf(device, bay)?.code);
}

export function fragranceName(device, bay) {
  const b = bayOf(device, bay);
  if (!b) return null;
  return b.fragrance?.name ?? (b.code ? `Unknown (${b.code})` : null);
}

/** Remaining fragrance in percent (0-100), or null when unknown. */
export function fragranceRemaining(device, bay, nowSeconds = Date.now() / 1000) {
  const b = bayOf(device, bay);
  if (!b) return null;
  if (b.remaining && typeof b.remaining.percent === 'number') {
    return Math.round(b.remaining.percent);
  }
  const hours = b.fragrance?.expectedLifeHours;
  if (!hours) return null;
  let used = b.wearingTime ?? 0;
  if (b.activeAt && !device.lastConnectedAt) used += Math.max(0, nowSeconds - b.activeAt);
  const life = hours * 3600;
  return Math.round((Math.max(life - used, 0) / life) * 100);
}

// A timer that ended can leave the controller on "timer" with a stale activeAt.
const hasStaleTimer = (device) =>
  device.controller === 'timer' && !device.timer && !device.oscillation?.state;

/** The bay currently diffusing, or null. */
export function activeBay(device) {
  if (hasStaleTimer(device)) return null;
  return BAYS.find((bay) => bayOf(device, bay)?.activeAt) ?? null;
}

export const isDiffusing = (device) => activeBay(device) !== null;

/**
 * What a new intensity must target: the bay and the controller. With a running
 * timer the timer's own settings are changed, otherwise the device default
 * ("default" controller; schedules are left alone).
 */
export function intensityTarget(device) {
  const timer = device.controller === 'timer' && device.timer ? device.timer : null;
  const bay = activeBay(device) ?? timer?.bay ?? null;
  let intensity = bay ? device.deviceDefaults?.[`bay${bay}Intensity`] : null;
  if (timer && device.diffusionMode !== 'oscillation-multi-bay') intensity = timer.intensity;
  return {
    bay,
    controller: timer && device.diffusionMode !== 'oscillation-multi-bay' ? 'timer' : 'default',
    intensity: Number.isFinite(Number(intensity)) ? Number(intensity) : null,
  };
}

/** Current intensity, 1-10, or 0 when nothing diffuses. */
export function currentIntensity(device) {
  if (activeBay(device) === null) return 0;
  const { intensity } = intensityTarget(device);
  return intensity > 0 ? intensity : INTENSITY_MIN;
}

/** Night light settings of the device (defaults), or null if it has none. */
export function nightlight(device) {
  const data = device?.deviceDefaults?.nightlight;
  if (!data) return null;
  return {
    active: Boolean(data.active),
    brightness: Number(data.brightness) || INTENSITY_MIN,
    color: String(data.color ?? 'FFFFFF').replace('#', ''),
  };
}

export function deviceName(device) {
  return device.displayName?.name || device.roomName || `Pura ${device.modelType}`;
}
