/**
 * Resolves public runtime configuration injected via `/config.js`,
 * falling back to Vite's `import.meta.env` and finally to an optional default value.
 *
 * @param {string} key
 * @param {string} [fallback]
 * @returns {string | undefined}
 */
export function getRuntimeConfig(key, fallback) {
  const runtimeValue =
    typeof window !== 'undefined' && window.APP_CONFIG ? window.APP_CONFIG[key] : undefined;

  if (typeof runtimeValue === 'string' && runtimeValue.trim() !== '') {
    return runtimeValue.trim();
  }

  const buildValue = typeof import.meta !== 'undefined' ? import.meta.env?.[key] : undefined;
  if (typeof buildValue === 'string' && buildValue.trim() !== '') {
    return buildValue.trim();
  }

  return fallback;
}
