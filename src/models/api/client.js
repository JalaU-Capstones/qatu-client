import { createClient } from '@supabase/supabase-js';

import { getRuntimeConfig } from '../../config/runtimeConfig.js';
import { authStore } from '../../store/authStore.js';
import { DEFAULT_LOCALE, detectBrowserTimeZone } from '../../utils/localeTimeZone.js';
import { getCsrfToken, isCsrfExemptPath, isMutatingMethod, isRecoveryAuthPath } from './csrf.js';

/** Matches every PKCE verifier slot key (`*-code-verifier`). */
export const PKCE_STORAGE_KEY_PATTERN = /-code-verifier$/;

/**
 * Storage adapter for the Supabase auth client: persists only PKCE verifier
 * keys to localStorage (they must survive the Google redirect); tokens stay
 * in memory and never touch persistent storage.
 *
 * @returns {Storage}
 */
export function createAuthStorage() {
  const memory = new Map();
  const persistent =
    typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;

  const isPkceKey = (key) => PKCE_STORAGE_KEY_PATTERN.test(key);

  return {
    getItem(key) {
      if (isPkceKey(key) && persistent) {
        return persistent.getItem(key);
      }
      return memory.get(key) ?? null;
    },
    setItem(key, value) {
      if (isPkceKey(key) && persistent) {
        persistent.setItem(key, value);
        return;
      }
      memory.set(key, value);
    },
    removeItem(key) {
      if (isPkceKey(key) && persistent) {
        persistent.removeItem(key);
        return;
      }
      memory.delete(key);
    },
  };
}

/**
 * Supabase auth client shared application-wide. Consumes the PKCE code on
 * `/auth/callback` and emits SIGNED_IN for the OAuth handoff.
 */
export const supabase = createClient(
  getRuntimeConfig('VITE_SUPABASE_URL', 'http://127.0.0.1:54321'),
  getRuntimeConfig('VITE_SUPABASE_ANON_KEY'),
  {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      autoRefreshToken: false,
      storage: createAuthStorage(),
    },
  }
);

const DEFAULT_BASE_URL = getRuntimeConfig('VITE_API_BASE_URL', 'http://localhost:3000/v1');

export function buildApiUrl(path, baseUrl = DEFAULT_BASE_URL) {
  return new URL(`${baseUrl}${path}`, window.location.origin);
}

function getLocaleContext() {
  const locale = authStore.getLocale?.() || DEFAULT_LOCALE;
  const timeZone = authStore.getTimeZone?.() || detectBrowserTimeZone();
  return { locale, timeZone };
}

function createRequestContext(path) {
  const { locale, timeZone } = getLocaleContext();
  const requestUrl = buildApiUrl(path);
  return {
    url: requestUrl.toString(),
    headers: {
      'Accept-Language': locale,
      'X-Locale': locale,
      'X-Timezone': timeZone,
    },
  };
}

/** Clears the session, emits `qatu:auth-expired` and throws SESSION_EXPIRED. */
function _handleHardAuthFailure() {
  authStore.clearSession();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('qatu:auth-expired'));
  }
  const err = new Error('SESSION_EXPIRED');
  err.code = 'SESSION_EXPIRED';
  err.status = 401;
  throw err;
}

/**
 * Calls `POST /auth/refresh` with cookies attached. Deliberately bypasses
 * `apiFetch` to avoid recursion.
 *
 * @returns {Promise<Response>}
 * @private
 */
async function _refreshSession() {
  const { url, headers } = createRequestContext('/auth/refresh');
  return fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
}

/**
 * Session probes expect a 401 when the visitor is anonymous. Those 401s must
 * reach the caller (e.g. `AuthBootstrapService`) instead of being converted
 * into the global SESSION_EXPIRED failure.
 *
 * @param {string} path
 * @returns {boolean}
 */
function isExpectedAuthFailure(path) {
  const normalized = String(path || '').split(/[?#]/, 1)[0];
  return normalized === '/auth/me';
}

/**
 * Authenticated fetch wrapper for the Qatu API. Sends cookies and the CSRF
 * header on mutating requests; on `REFRESH_REQUIRED` 401s it refreshes the
 * session and retries once, then throws SESSION_EXPIRED on failure.
 *
 * @param {string} path
 * @param {RequestInit & { withAuth?: boolean }} [options]
 * @returns {Promise<Response>}
 */
export async function apiFetch(path, options = {}) {
  const { headers, ...rest } = options;
  delete rest.withAuth;

  const requestContext = createRequestContext(path);
  const url = requestContext.url;
  const method = (rest.method || 'GET').toUpperCase();
  const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData;
  const finalHeaders = buildRequestHeaders(
    path,
    method,
    isFormData,
    requestContext.headers,
    headers
  );
  const response = await sendRequest(url, rest, method, finalHeaders);

  if (
    response.status !== 401 ||
    isCsrfExemptPath(path) ||
    isRecoveryAuthPath(path) ||
    isExpectedAuthFailure(path)
  ) {
    return response;
  }
  return handleUnauthorizedResponse({ response, path, url, rest, method, finalHeaders });
}

function buildRequestHeaders(path, method, isFormData, contextHeaders, headers) {
  const finalHeaders = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...contextHeaders,
    ...(headers || {}),
  };
  addCsrfHeader(finalHeaders, path, method);
  return finalHeaders;
}

function addCsrfHeader(headers, path, method) {
  if (!isMutatingMethod(method) || isCsrfExemptPath(path)) return;
  const csrf = getCsrfToken();
  if (csrf) headers['X-CSRF-Token'] = csrf;
}

function sendRequest(url, rest, method, headers) {
  return fetch(url, {
    ...rest,
    method,
    headers,
    credentials: 'include',
  });
}

async function handleUnauthorizedResponse({ response, path, url, rest, method, finalHeaders }) {
  const cloned = response.clone();
  const errBody = await cloned.json().catch(() => ({}));
  if (errBody?.error?.code !== 'REFRESH_REQUIRED') return _handleHardAuthFailure();

  const refreshed = await tryRefreshSession();
  if (!refreshed) return _handleHardAuthFailure();

  const retryHeaders = { ...finalHeaders };
  addCsrfHeader(retryHeaders, path, method);
  const retried = await sendRequest(url, rest, method, retryHeaders);
  return retried.status === 401 ? _handleHardAuthFailure() : retried;
}

async function tryRefreshSession() {
  try {
    const response = await _refreshSession();
    return Boolean(response?.ok);
  } catch {
    return false;
  }
}
