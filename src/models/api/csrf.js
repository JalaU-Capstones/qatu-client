/**
 * CSRF helper for the double-submit cookie pattern.
 *
 * The backend sets a `csrf_token` cookie on login/register/refresh. This
 * cookie is NOT HttpOnly — the frontend MUST read it and echo the value in
 * the `X-CSRF-Token` header on every state-changing request (POST/PATCH/PUT/
 * DELETE) EXCEPT the explicit auth allowlist below, which mirrors the backend
 * `csrfMiddleware.js` allowlist. An explicit allowlist (not a `/auth/` path
 * prefix) keeps `POST /auth/reset-password` CSRF-protected.
 *
 * Why not a store? The value lives in the cookie already; reading it is
 * cheap and idempotent. No need to mirror it in memory.
 */

/**
 * Auth endpoints that do not require the `X-CSRF-Token` header.
 * Must stay in sync with the backend `CSRF_EXEMPT_PATHS` allowlist.
 */
export const CSRF_EXEMPT_PATHS = Object.freeze([
  '/auth/register',
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/auth/oauth/exchange',
  '/auth/forgot-password',
  '/auth/recovery/exchange',
]);

/**
 * Password-recovery endpoints. A `401` from these must reach the caller with
 * its real backend code/message instead of triggering the global
 * `SESSION_EXPIRED` hard-auth failure.
 */
export const RECOVERY_AUTH_PATHS = Object.freeze([
  '/auth/recovery/exchange',
  '/auth/reset-password',
]);

/**
 * Strips the query string and hash so route matching only sees the path.
 *
 * @param {string} path
 * @returns {string}
 */
function normalizePath(path) {
  if (typeof path !== 'string') return '';
  return path.split(/[?#]/, 1)[0];
}

/**
 * Reads a cookie value by name from `document.cookie`.
 * Returns `null` when not found, when running in a non-browser environment,
 * or when the value is empty.
 *
 * @param {string} name
 * @returns {string|null}
 */
export function readCookie(name) {
  if (typeof document === 'undefined' || typeof document.cookie !== 'string') {
    return null;
  }
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const raw of parts) {
    const part = raw.trim();
    if (part.startsWith(prefix)) {
      const value = part.slice(prefix.length);
      // Cookies with empty values: treat as missing (logout clears them with
      // an empty value + Max-Age=0, so this path is reachable).
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

/**
 * Returns the current CSRF token from the `csrf_token` cookie, or `null`.
 *
 * @returns {string|null}
 */
export function getCsrfToken() {
  return readCookie('csrf_token');
}

/**
 * Returns `true` for HTTP methods that mutate state on the server.
 * GET / HEAD / OPTIONS are safe and do not require CSRF.
 *
 * @param {string} method
 * @returns {boolean}
 */
export function isMutatingMethod(method) {
  const m = (method || 'GET').toUpperCase();
  return m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE';
}

/**
 * Returns `true` for paths exempt from CSRF. Uses the explicit backend
 * allowlist; paths that merely share the `/auth/` prefix (for example
 * `/auth/reset-password`) are NOT exempt.
 *
 * @param {string} path  Relative API path (e.g. "/auth/login", "/cart/items")
 * @returns {boolean}
 */
export function isCsrfExemptPath(path) {
  const normalized = normalizePath(path);
  return normalized !== '' && CSRF_EXEMPT_PATHS.includes(normalized);
}

/**
 * Returns `true` for the password-recovery endpoints whose `401` responses
 * must be surfaced as-is (expired/replayed link, wrong CSRF token).
 *
 * @param {string} path Relative API path.
 * @returns {boolean}
 */
export function isRecoveryAuthPath(path) {
  const normalized = normalizePath(path);
  return normalized !== '' && RECOVERY_AUTH_PATHS.includes(normalized);
}
