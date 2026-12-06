// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. Defaults MUST stay consistent with the manifest `default`s.
// -----------------------------------------------------------------------------

export const DEFAULT_CONFIG = {
  email: '',
  password: '',
  // Remaining fragrance (%) at or under which the `refill_low` trigger fires.
  low_refill_threshold: 15,
};

/**
 * Merge the user config with the defaults and force the types.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const threshold = Number(raw.low_refill_threshold ?? DEFAULT_CONFIG.low_refill_threshold);
  return {
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    low_refill_threshold: Number.isFinite(threshold)
      ? Math.min(90, Math.max(1, threshold))
      : DEFAULT_CONFIG.low_refill_threshold,
  };
}
