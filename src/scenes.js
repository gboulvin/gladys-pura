// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), keyed by the manifest `key` and
// registered by index.js with `gladys.onSceneAction`. Fields arrive resolved;
// the returned object holds the declared scalar `outputs`. Throwing fails this
// action only. The `refill_low` TRIGGER is fired from the poll, never from an
// action (it would loop through the integration).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { applyIntensity, applyNightlight } from './devices/index.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async set_intensity(gladys, { fields, client }) {
    logger.info(`Scene action set_intensity <- ${fields.device} = ${fields.intensity}`);
    const intensity = Number(fields.intensity);
    if (!Number.isFinite(intensity) || intensity < 0 || intensity > 10) {
      throw new Error('The intensity must be between 0 (stop) and 10');
    }
    return { success: await applyIntensity(gladys, client, fields.device, intensity) };
  },

  async stop_diffusion(gladys, { fields, client }) {
    logger.info(`Scene action stop_diffusion <- ${fields.device}`);
    return { success: await applyIntensity(gladys, client, fields.device, 0) };
  },

  async set_nightlight(gladys, { fields, client }) {
    logger.info(`Scene action set_nightlight <- ${fields.device}`);
    const settings = { active: fields.state !== 'off' };
    if (fields.brightness !== undefined && fields.brightness !== null && fields.brightness !== '') {
      const brightness = Number(fields.brightness);
      if (!Number.isFinite(brightness) || brightness < 1 || brightness > 10) {
        throw new Error('The brightness must be between 1 and 10');
      }
      settings.brightness = Math.round(brightness);
    }
    return { success: await applyNightlight(gladys, client, fields.device, settings) };
  },
};
