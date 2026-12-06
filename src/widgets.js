// -----------------------------------------------------------------------------
// Dashboard widget `diffusers`: for each diffuser, live tiles bound to the
// device features (state, intensity, refill) and a computed status list, plus
// a button that stops them all. Content is declarative (see the SDK README).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import {
  BAYS,
  deviceName,
  fragranceName,
  fragranceRemaining,
  hasFragrance,
  isDiffusing,
} from './pura.js';
import { FEATURE, featureExternalId } from './devices/diffuser.js';

const logger = createLogger({ name: 'widgets' });

export const DIFFUSERS_WIDGET = 'diffusers';
const ACTIONS = { STOP_ALL: 'stop_all' };

// Tile labels hold 24 characters at most.
const short = (text) => String(text).slice(0, 24);

const TEXT = {
  diffusing: { en: 'Diffusing', fr: 'Diffuse', de: 'Diffundiert', es: 'Difundiendo' },
  idle: { en: 'Idle', fr: 'À l’arrêt', de: 'Aus', es: 'Apagado' },
  noDiffuser: {
    en: 'No diffuser found: check your Pura account in the configuration.',
    fr: 'Aucun diffuseur : vérifiez le compte Pura dans la configuration.',
    de: 'Kein Diffusor gefunden: Pura-Konto in der Konfiguration prüfen.',
    es: 'Ningún difusor: revise la cuenta Pura en la configuración.',
  },
  // 24 characters at most per language (button label).
  stop: { en: 'Stop all', fr: 'Tout arrêter', de: 'Alles stoppen', es: 'Detener todo' },
  stopped: {
    en: 'Diffusers stopped.',
    fr: 'Diffuseurs arrêtés.',
    de: 'Diffusoren gestoppt.',
    es: 'Difusores detenidos.',
  },
};

export const WIDGETS = {
  [DIFFUSERS_WIDGET]: {
    async get(gladys, { client }) {
      logger.debug(`onWidgetGet <- ${DIFFUSERS_WIDGET}`);
      const devices = Object.values(await client.getDevices());
      if (devices.length === 0) {
        return { ttl_seconds: 60, components: [{ type: 'text', text: TEXT.noDiffuser }] };
      }
      const components = [];
      const items = [];
      for (const device of devices) {
        const ext = (feature) => featureExternalId(gladys, device, feature);
        const name = deviceName(device);
        items.push({
          label: name,
          icon: 'wind',
          value: isDiffusing(device) ? TEXT.diffusing : TEXT.idle,
          color: isDiffusing(device) ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
        });
        components.push({
          type: 'value',
          label: short(name),
          icon: 'sliders',
          device_feature: ext(FEATURE.INTENSITY),
        });
        for (const bay of BAYS) {
          if (!hasFragrance(device, bay) || fragranceRemaining(device, bay) === null) continue;
          components.push({
            type: 'value',
            label: short(fragranceName(device, bay)),
            icon: 'droplet',
            device_feature: ext(FEATURE.refill(bay)),
          });
        }
      }
      return {
        // Live tiles follow the published states; the list below is computed.
        ttl_seconds: 60,
        components: [
          { type: 'status', items },
          ...components,
          {
            type: 'button',
            label: TEXT.stop,
            icon: 'power',
            style: 'secondary',
            action: { key: ACTIONS.STOP_ALL, params: {} },
          },
        ],
      };
    },

    async action(gladys, { actionKey, client }) {
      logger.info(`onWidgetAction <- ${DIFFUSERS_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.STOP_ALL) {
        for (const device of Object.values(await client.getDevices())) {
          await client.stopAll(device.deviceId);
        }
        return TEXT.stopped;
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull the widgets now (config change, reconnection). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
