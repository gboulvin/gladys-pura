// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration (Pura diffusers).
//
// SDK wiring only: handlers are registered BEFORE connect(); the Pura cloud
// logic lives in src/. The SDK reads GLADYS_HOST_API_URL,
// GLADYS_INTEGRATION_TOKEN and GLADYS_INTEGRATION_SELECTOR by itself.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import {
  buildDiscoveredDevices,
  createClient,
  handleSetValue,
  pollDevice,
} from './src/devices/index.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();

// Current configuration and cloud client (rebuilt on every config update).
let config = normalizeConfig();
let client = createClient(config);

const NOT_CONFIGURED = {
  en: 'Enter your Pura e-mail and password in the configuration.',
  fr: 'Renseignez l’e-mail et le mot de passe Pura dans la configuration.',
  de: 'Pura-E-Mail und Passwort in der Konfiguration eintragen.',
  es: 'Introduzca el correo y la contraseña de Pura en la configuración.',
};

function applyConfig(raw) {
  config = normalizeConfig(raw);
  client = createClient(config);
}

// Publish the diffusers of the account and report the connection status.
async function publishDevices() {
  if (!client.isConfigured()) {
    await gladys.setConnectionStatus(false, NOT_CONFIGURED);
    return;
  }
  try {
    await gladys.publishDiscoveredDevices(await buildDiscoveredDevices(gladys, client));
    await gladys.setConnectionStatus(true);
  } catch (err) {
    // The message never contains the password (see src/cognito.js).
    logger.error(`Pura cloud unreachable: ${err.message}`);
    await gladys.setConnectionStatus(false, {
      en: 'Cannot reach Pura: check the e-mail and the password.',
      fr: 'Pura est injoignable : vérifiez l’e-mail et le mot de passe.',
      de: 'Pura nicht erreichbar: E-Mail und Passwort prüfen.',
      es: 'No se puede acceder a Pura: revise el correo y la contraseña.',
    });
  }
}

gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing discovered devices');
  await publishDevices();
});

gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  // Throwing sends a success:false acknowledgement to Gladys.
  await handleSetValue(gladys, client, device, feature, value);
});

gladys.onPoll(async (device) => {
  await pollDevice(gladys, client, device, config);
});

for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config, client }));
}

for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config, client }));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, config, client }),
    );
  }
}

gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  applyConfig(newConfig);
  await publishDevices();
  refreshWidgets(gladys);
});

gladys.on('connected', async () => {
  try {
    applyConfig(await gladys.getConfig());
    await publishDevices();
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Initialisierung fehlgeschlagen, siehe Logs der Integration.',
        es: 'La inicialización falló, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the Pura integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
