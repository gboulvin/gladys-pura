// -----------------------------------------------------------------------------
// Device type: PURA DIFFUSER (wall, plus, mini, luxe).
//
// One Gladys device per diffuser, built from what the Pura cloud lists. The
// external id is derived from the diffuser's own id (its MAC), never from its
// name: renaming it in the Pura app must not orphan the Gladys device.
//
// Features:
//   - diffusion (switch)            on = always on, off = stop all
//   - intensity (dimmer, 0-10)      0 stops, 1-10 sets the running bay
//   - night light (light) + its brightness, for the models that have one
//   - refill level of each loaded vial (%), one per bay
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import {
  BAYS,
  INTENSITY_MAX,
  INTENSITY_MIN,
  activeBay,
  currentIntensity,
  deviceName,
  fragranceName,
  fragranceRemaining,
  hasFragrance,
  intensityTarget,
  isDiffusing,
  nightlight,
} from '../pura.js';

const logger = createLogger({ name: 'diffuser' });

export const DEVICE_TYPE = 'diffuser';
export const REFILL_LOW_TRIGGER = 'refill_low';

export const FEATURE = {
  DIFFUSION: 'diffusion',
  INTENSITY: 'intensity',
  NIGHTLIGHT: 'nightlight',
  NIGHTLIGHT_BRIGHTNESS: 'nightlight-brightness',
  refill: (bay) => `refill-bay${bay}`,
};

// The MAC without separators, lowercase: stable whatever the name the user gave.
const idsOfPlatformId = (gladys, deviceId) =>
  gladys.externalIds(DEVICE_TYPE, deviceId.toLowerCase().replace(/[^0-9a-z]/g, ''));
const idsOf = (gladys, device) => idsOfPlatformId(gladys, device.deviceId);

export const featureExternalId = (gladys, device, feature) =>
  idsOf(gladys, device).feature(feature);

export const externalIdOf = (gladys, deviceId) => idsOfPlatformId(gladys, deviceId).device;

/** Discovery payload of one diffuser. */
export function buildDevice(gladys, device) {
  const ids = idsOf(gladys, device);
  const features = [
    {
      name: 'Diffusion',
      external_id: ids.feature(FEATURE.DIFFUSION),
      category: DEVICE_FEATURE_CATEGORIES.SWITCH,
      type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
      min: 0,
      max: 1,
      read_only: false,
      has_feedback: true,
      keep_history: true,
    },
    {
      name: 'Intensity',
      external_id: ids.feature(FEATURE.INTENSITY),
      category: DEVICE_FEATURE_CATEGORIES.SWITCH,
      type: DEVICE_FEATURE_TYPES.SWITCH.DIMMER,
      min: 0,
      max: INTENSITY_MAX,
      read_only: false,
      has_feedback: true,
      keep_history: true,
    },
  ];
  if (nightlight(device)) {
    features.push(
      {
        name: 'Night light',
        external_id: ids.feature(FEATURE.NIGHTLIGHT),
        category: DEVICE_FEATURE_CATEGORIES.LIGHT,
        type: DEVICE_FEATURE_TYPES.LIGHT.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
      {
        name: 'Night light brightness',
        external_id: ids.feature(FEATURE.NIGHTLIGHT_BRIGHTNESS),
        category: DEVICE_FEATURE_CATEGORIES.LIGHT,
        type: DEVICE_FEATURE_TYPES.LIGHT.BRIGHTNESS,
        min: INTENSITY_MIN,
        max: INTENSITY_MAX,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
    );
  }
  for (const bay of BAYS) {
    if (!hasFragrance(device, bay)) continue;
    features.push({
      name: `Refill level, slot ${bay}`,
      external_id: ids.feature(FEATURE.refill(bay)),
      category: DEVICE_FEATURE_CATEGORIES.LEVEL_SENSOR,
      type: DEVICE_FEATURE_TYPES.LEVEL_SENSOR.LIQUID_LEVEL_PERCENT,
      unit: DEVICE_FEATURE_UNITS.PERCENT,
      min: 0,
      max: 100,
      read_only: true,
      has_feedback: false,
      keep_history: true,
    });
  }
  return {
    name: deviceName(device),
    external_id: ids.device,
    // The cloud is polled once a minute at most (the client caches the list).
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features,
  };
}

/** States of every feature published for this diffuser. */
export function statesOf(gladys, device) {
  const ids = idsOf(gladys, device);
  const states = [
    {
      device_feature_external_id: ids.feature(FEATURE.DIFFUSION),
      state: isDiffusing(device) ? 1 : 0,
    },
    { device_feature_external_id: ids.feature(FEATURE.INTENSITY), state: currentIntensity(device) },
  ];
  const light = nightlight(device);
  if (light) {
    states.push(
      { device_feature_external_id: ids.feature(FEATURE.NIGHTLIGHT), state: light.active ? 1 : 0 },
      {
        device_feature_external_id: ids.feature(FEATURE.NIGHTLIGHT_BRIGHTNESS),
        state: light.brightness,
      },
    );
  }
  for (const bay of BAYS) {
    const remaining = hasFragrance(device, bay) ? fragranceRemaining(device, bay) : null;
    if (remaining !== null) {
      states.push({
        device_feature_external_id: ids.feature(FEATURE.refill(bay)),
        state: remaining,
      });
    }
  }
  return states;
}

// Remaining level seen at the previous poll, per feature: the trigger fires
// when the level CROSSES the threshold, not at every poll below it.
const lastRemaining = new Map();

export function resetRefillMemory() {
  lastRemaining.clear();
}

/** Fire `refill_low` for each bay that just dropped under the threshold. */
export async function fireRefillTriggers(gladys, device, threshold) {
  for (const bay of BAYS) {
    if (!hasFragrance(device, bay)) continue;
    const remaining = fragranceRemaining(device, bay);
    if (remaining === null) continue;
    const key = `${device.deviceId}:${bay}`;
    const previous = lastRemaining.get(key);
    lastRemaining.set(key, remaining);
    if (previous !== undefined && previous > threshold && remaining <= threshold) {
      await gladys.publishSceneEvent(REFILL_LOW_TRIGGER, {
        device: externalIdOf(gladys, device.deviceId),
        device_name: deviceName(device),
        bay,
        fragrance: fragranceName(device, bay) ?? '',
        remaining,
      });
    }
  }
}

/** Publish the states of one diffuser and fire its triggers. */
export async function syncDevice(gladys, device, config) {
  await gladys.publishChangedStates(statesOf(gladys, device), { heartbeat: 30 * 60 * 1000 });
  await fireRefillTriggers(gladys, device, config.low_refill_threshold);
}

// --- Commands -------------------------------------------------------------------

/** Start (or change) diffusion; resolves false when no vial is loaded. */
export async function setIntensity(client, device, intensity) {
  if (intensity <= 0) {
    await client.stopAll(device.deviceId);
    return true;
  }
  const level = Math.min(INTENSITY_MAX, Math.max(INTENSITY_MIN, Math.round(intensity)));
  const target = intensityTarget(device);
  const bay = target.bay ?? BAYS.find((b) => hasFragrance(device, b)) ?? null;
  if (bay === null) return false;
  if (activeBay(device) === null) {
    // Nothing runs: start the bay first, then set its level.
    await client.setAlwaysOn(device.deviceId, bay);
  }
  await client.setIntensity(device.deviceId, {
    bay,
    controller: target.controller,
    intensity: level,
  });
  return true;
}

export async function setDiffusion(client, device, on) {
  if (!on) {
    await client.stopAll(device.deviceId);
    return true;
  }
  const bay = BAYS.find((b) => hasFragrance(device, b)) ?? null;
  if (bay === null) return false;
  await client.setAlwaysOn(device.deviceId, bay);
  return true;
}

export async function setNightlight(client, device, { active, brightness }) {
  const light = nightlight(device);
  if (!light) return false;
  await client.setNightlight(device.deviceId, {
    active: active ?? light.active,
    brightness: brightness ?? light.brightness,
    color: light.color,
    controller: 'default',
  });
  return true;
}

/** Route a Gladys command (feature + value) to the cloud. */
export async function onSetValue(gladys, client, device, feature, value) {
  const ids = idsOf(gladys, device);
  let done;
  switch (feature.external_id) {
    case ids.feature(FEATURE.DIFFUSION):
      done = await setDiffusion(client, device, value === 1);
      break;
    case ids.feature(FEATURE.INTENSITY):
      done = await setIntensity(client, device, value);
      break;
    case ids.feature(FEATURE.NIGHTLIGHT):
      done = await setNightlight(client, device, { active: value === 1 });
      break;
    case ids.feature(FEATURE.NIGHTLIGHT_BRIGHTNESS):
      done = await setNightlight(client, device, { active: true, brightness: value });
      break;
    default:
      throw new Error(`Read-only or unknown feature ${feature.external_id}`);
  }
  if (!done) throw new Error('No fragrance vial loaded in this diffuser');
  logger.info(`Command applied: ${feature.external_id} = ${value}`);
  // Reflect the command at once; the next poll publishes the cloud's own view.
  await gladys.publishState(feature.external_id, value);
}
