// -----------------------------------------------------------------------------
// Device registry. Pura diffusers are discovered from the cloud account (not a
// fixed list), so this module holds the client and the dispatch helpers:
// discovery, poll, command, and the lookups used by scenes and widgets.
// -----------------------------------------------------------------------------

import {
  REFILL_LOW_TRIGGER,
  buildDevice,
  externalIdOf,
  onSetValue,
  setIntensity,
  setNightlight,
  syncDevice,
} from './diffuser.js';
import { PuraClient } from '../pura.js';

// Every scene trigger key the code fires: each must be declared in the manifest.
export const SCENE_TRIGGER_KEYS = [REFILL_LOW_TRIGGER];

/** Build the client from the user's config. */
export function createClient(config, options = {}) {
  return new PuraClient({ email: config.email, password: config.password, ...options });
}

/** Discovery payload: one device per diffuser of the account. */
export async function buildDiscoveredDevices(gladys, client) {
  const devices = await client.getDevices({ force: true });
  return Object.values(devices).map((device) => buildDevice(gladys, device));
}

/** The cloud diffuser behind a Gladys device (or external id), if any. */
export async function findDevice(gladys, client, externalId) {
  const devices = await client.getDevices();
  return Object.values(devices).find((d) => externalIdOf(gladys, d.deviceId) === externalId);
}

async function requireDevice(gladys, client, externalId) {
  const device = await findDevice(gladys, client, externalId);
  if (!device) throw new Error(`Unknown diffuser ${externalId}`);
  return device;
}

export async function handleSetValue(gladys, client, gladysDevice, feature, value) {
  const device = await requireDevice(gladys, client, gladysDevice.external_id);
  await onSetValue(gladys, client, device, feature, value);
}

export async function pollDevice(gladys, client, gladysDevice, config) {
  const device = await findDevice(gladys, client, gladysDevice.external_id);
  if (!device) return false;
  await syncDevice(gladys, device, config);
  return true;
}

/** Scene action / widget helper: set the intensity of one diffuser by external id. */
export async function applyIntensity(gladys, client, externalId, intensity) {
  const device = await requireDevice(gladys, client, externalId);
  return setIntensity(client, device, intensity);
}

export async function applyNightlight(gladys, client, externalId, settings) {
  const device = await requireDevice(gladys, client, externalId);
  return setNightlight(client, device, settings);
}
