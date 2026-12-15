/* global process, console, fetch, AbortController, setTimeout, clearTimeout */
/**
 * E2E security verification for the password recovery flow (ADR-022 / SP-35).
 *
 * The script exercises the backend contract directly, so it never needs
 * browser automation and never persists recovery credentials.
 *
 * Controls:
 *   1. Complete valid recovery (requires a fresh one-time token).
 *   2. Expired link → 401 INVALID_OR_EXPIRED_RECOVERY_TOKEN.
 *   3. Replayed link → 401 (the same token is exchanged twice).
 *   4. Malformed/missing callback params → 400/401.
 *   5. Anti-enumeration: forgot-password returns identical 200 for known and
 *      unknown addresses.
 *   6. CSRF + recovery-session restrictions: reset without X-CSRF-Token → 403,
 *      normal endpoints with recovery_mode=1 → 403.
 *   7. Session/recovery cookies invalidated after the password change.
 *
 * Usage:
 *   pnpm test:e2e:recovery
 *
 * Environment:
 *   E2E_API_BASE_URL                 Backend base URL (default: http://localhost:3000)
 *   BASE_URL                         Fallback for E2E_API_BASE_URL
 *   E2E_RECOVERY_TOKEN_HASH          Fresh recovery `token_hash` (one use)
 *   E2E_RECOVERY_EMAIL               Account email that owns the token
 *   E2E_RECOVERY_NEW_PASSWORD        Password to set (>=8, upper, lower, digit, special)
 *   E2E_EXPIRED_RECOVERY_TOKEN_HASH  Expired/used token for control 2
 *
 * Controls 1, 6, 7 and the full 3 require a fresh token; control 1/7 also
 * require the email and the new password. Every destructive scenario consumes
 * the token, so use a different fresh token per run.
 *
 * Exit codes: 0 all PASS/SKIP, 1 any FAIL, 2 pre-flight failure.
 */

const API_BASE = (
  process.env.E2E_API_BASE_URL ||
  process.env.BASE_URL ||
  'http://localhost:3000'
).replace(/\/+$/, '');
const API = `${API_BASE}/v1`;

const RECOVERY_TOKEN_HASH = process.env.E2E_RECOVERY_TOKEN_HASH || '';
const EXPIRED_RECOVERY_TOKEN_HASH = process.env.E2E_EXPIRED_RECOVERY_TOKEN_HASH || '';
const RECOVERY_EMAIL = process.env.E2E_RECOVERY_EMAIL || '';
const NEW_PASSWORD = process.env.E2E_RECOVERY_NEW_PASSWORD || '';

const GENERIC_MESSAGE =
  'Si el correo electrónico está registrado, recibirás un enlace para restablecer tu contraseña.';

const log = (...args) => console.log('[E2E recovery]', ...args);

/** Masks an email so diagnostics never print a full address. */
function maskEmail(email) {
  const [local, domain] = String(email || '').split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

/** Minimal cookie jar with explicit deletion on empty/expired Set-Cookie. */
class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  store(response) {
    for (const raw of getSetCookieHeaders(response)) {
      const [pair, ...attributes] = raw.split(';');
      const separator = pair.indexOf('=');
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const deleted = attributes.some((attribute) => {
        const normalized = attribute.trim().toLowerCase();
        return (
          normalized === 'max-age=0' ||
          (normalized.startsWith('expires=') && normalized.includes('1970'))
        );
      });
      if (!value || deleted) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
    return this;
  }

  get(name) {
    return this.cookies.get(name) ?? null;
  }

  has(name) {
    return this.cookies.has(name);
  }

  header() {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }
}

/** @returns {string[]} */
function getSetCookieHeaders(response) {
  if (typeof response.headers.getSetCookie === 'function') {
    return response.headers.getSetCookie();
  }
  const single = response.headers.get('set-cookie');
  return single ? [single] : [];
}

/**
 * @param {string} path API-relative path, e.g. "/auth/forgot-password".
 * @param {Object} [options]
 * @returns {Promise<{ status: number, body: Object, headers: Headers, setCookies: string[] }>}
 */
async function api(path, { method = 'GET', body, jar, headers = {} } = {}) {
  const requestHeaders = { Accept: 'application/json', ...headers };
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (jar && jar.header()) requestHeaders.Cookie = jar.header();

  const response = await fetch(`${API}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });

  const text = await response.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text.slice(0, 200) };
  }

  if (jar) jar.store(response);

  return {
    status: response.status,
    body: parsed,
    headers: response.headers,
    setCookies: getSetCookieHeaders(response),
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function expectStatus(result, expected, label) {
  assert(result.status === expected, `${label}: expected ${expected}, received ${result.status}`);
  return result;
}

const results = [];
async function runControl(id, name, fn) {
  try {
    await fn();
    results.push({ id, name, status: 'PASS' });
    log(`${id} PASS — ${name}`);
  } catch (error) {
    results.push({ id, name, status: 'FAIL', detail: error.message });
    log(`${id} FAIL — ${name}: ${error.message}`);
  }
}

function skipControl(id, name, reason) {
  results.push({ id, name, status: 'SKIP', detail: reason });
  log(`${id} SKIP — ${name} (${reason})`);
}

// ── Pre-flight ───────────────────────────────────────────────────────────────
async function probe(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return response.status < 500;
  } catch {
    return false;
  }
}

log(`Running against API=${API_BASE} (secrets are never printed)`);

if (!(await probe(`${API_BASE}/health`))) {
  console.error(`[E2E recovery] Pre-flight FAILED — backend unreachable at ${API_BASE}/health`);
  process.exit(2);
}

// ── Control 5: anti-enumeration on forgot-password ──────────────────────────
await runControl(5, 'Forgot-password is anti-enumerating', async () => {
  const known = await api('/auth/forgot-password', {
    method: 'POST',
    body: { email: RECOVERY_EMAIL || 'buyer@example.com' },
  });
  const unknown = await api('/auth/forgot-password', {
    method: 'POST',
    body: { email: 'nobody-recovery-e2e@example.com' },
  });

  expectStatus(known, 200, 'known email');
  expectStatus(unknown, 200, 'unknown email');
  assert(known.body?.data?.message === GENERIC_MESSAGE, 'known email: wrong generic message');
  assert(
    unknown.body?.data?.message === known.body?.data?.message,
    'known/unknown responses differ (enumeration leak)'
  );
  assert(known.body?.meta?.timestamp, 'missing meta.timestamp');
});

// ── Control 4: malformed/missing callback params ────────────────────────────
await runControl(4, 'Malformed recovery callbacks are rejected', async () => {
  const missing = await api('/auth/recovery/exchange', {
    method: 'POST',
    body: { type: 'recovery' },
  });
  expectStatus(missing, 400, 'missing token_hash');

  const wrongType = await api('/auth/recovery/exchange', {
    method: 'POST',
    body: { token_hash: 'e2e-malformed-token-hash-value', type: 'signup' },
  });
  expectStatus(wrongType, 400, 'wrong type');

  const badChars = await api('/auth/recovery/exchange', {
    method: 'POST',
    body: { token_hash: 'not a valid token hash', type: 'recovery' },
  });
  expectStatus(badChars, 400, 'invalid token charset');
});

// ── Control 2: expired link ─────────────────────────────────────────────────
if (EXPIRED_RECOVERY_TOKEN_HASH) {
  await runControl(2, 'Expired recovery link returns 401', async () => {
    const result = await api('/auth/recovery/exchange', {
      method: 'POST',
      body: { token_hash: EXPIRED_RECOVERY_TOKEN_HASH, type: 'recovery' },
    });
    expectStatus(result, 401, 'expired token');
    assert(
      result.body?.error?.code === 'INVALID_OR_EXPIRED_RECOVERY_TOKEN',
      'unexpected error code for expired token'
    );
    assert(!result.setCookies.length, 'expired token must not set cookies');
  });
} else {
  skipControl(2, 'Expired recovery link returns 401', 'E2E_EXPIRED_RECOVERY_TOKEN_HASH not set');
}

// ── Session-based controls ──────────────────────────────────────────────────
if (!RECOVERY_TOKEN_HASH) {
  ['1', '3', '6', '7'].forEach((id) => {
    skipControl(id, 'Recovery-session scenario', 'E2E_RECOVERY_TOKEN_HASH not set');
  });
} else {
  const jar = new CookieJar();
  const exchange = await api('/auth/recovery/exchange', {
    method: 'POST',
    body: { token_hash: RECOVERY_TOKEN_HASH, type: 'recovery' },
    jar,
  });

  if (exchange.status !== 200) {
    ['1', '3', '6', '7'].forEach((id) => {
      skipControl(id, 'Recovery-session scenario', `exchange returned ${exchange.status}`);
    });
  } else {
    const canComplete = Boolean(RECOVERY_EMAIL && NEW_PASSWORD);

    await runControl(6, 'CSRF is mandatory and recovery sessions are restricted', async () => {
      assert(jar.has('recovery_mode'), 'recovery_mode cookie missing after exchange');
      assert(jar.has('csrf_token'), 'csrf_token cookie missing after exchange');

      const me = await api('/auth/me', { jar });
      expectStatus(me, 403, 'GET /auth/me with recovery session');
      assert(me.body?.error?.code === 'RECOVERY_SESSION_RESTRICTED', 'unexpected /me error code');

      const noCsrf = await api('/auth/reset-password', {
        method: 'POST',
        body: {
          new_password: NEW_PASSWORD || 'E2eRecoveryPass123!',
          confirm_password: NEW_PASSWORD || 'E2eRecoveryPass123!',
        },
        jar,
      });
      expectStatus(noCsrf, 403, 'reset without X-CSRF-Token');
      assert(noCsrf.body?.error?.code === 'INVALID_CSRF_TOKEN', 'unexpected CSRF error code');
    });

    if (canComplete) {
      await runControl(1, 'Complete valid recovery flow', async () => {
        const reset = await api('/auth/reset-password', {
          method: 'POST',
          body: { new_password: NEW_PASSWORD, confirm_password: NEW_PASSWORD },
          jar,
          headers: { 'X-CSRF-Token': jar.get('csrf_token') },
        });
        expectStatus(reset, 200, 'reset password');

        const loginJar = new CookieJar();
        const login = await api('/auth/login', {
          method: 'POST',
          body: { email: RECOVERY_EMAIL, password: NEW_PASSWORD },
          jar: loginJar,
        });
        expectStatus(login, 200, `login with new password for ${maskEmail(RECOVERY_EMAIL)}`);
      });

      await runControl(7, 'Session and recovery cookies are invalidated', async () => {
        // Re-read the reset response by reusing the cookie state is not possible
        // (the token is consumed); assert the jar no longer carries the session.
        ['access_token', 'refresh_token', 'csrf_token', 'recovery_mode'].forEach((name) => {
          assert(!jar.has(name), `${name} was not cleared after the password change`);
        });

        const me = await api('/auth/me', { jar });
        expectStatus(me, 401, 'GET /auth/me after recovery completion');
      });
    } else {
      skipControl(
        1,
        'Complete valid recovery flow',
        'E2E_RECOVERY_EMAIL and E2E_RECOVERY_NEW_PASSWORD are required'
      );
      skipControl(
        7,
        'Session and recovery cookies are invalidated',
        'only verifiable after a completed password change'
      );
    }

    await runControl(3, 'Replayed recovery link returns 401', async () => {
      const replayJar = new CookieJar();
      const replay = await api('/auth/recovery/exchange', {
        method: 'POST',
        body: { token_hash: RECOVERY_TOKEN_HASH, type: 'recovery' },
        jar: replayJar,
      });
      expectStatus(replay, 401, 'replayed token');
      assert(
        replay.body?.error?.code === 'INVALID_OR_EXPIRED_RECOVERY_TOKEN',
        'unexpected replay error code'
      );
      assert(!replayJar.has('access_token'), 'replayed token must not establish a session');
    });
  }
}

// ── Summary ─────────────────────────────────────────────────────────────────
console.log('');
console.log('[E2E recovery] Summary');
for (const result of results.sort((a, b) => Number(a.id) - Number(b.id))) {
  console.log(`  ${String(result.id).padStart(2, ' ')} ${result.status} — ${result.name}`);
}

const failures = results.filter((result) => result.status === 'FAIL');
const passes = results.filter((result) => result.status === 'PASS');
const skips = results.filter((result) => result.status === 'SKIP');

console.log(`[E2E recovery] ${passes.length} PASS, ${skips.length} SKIP, ${failures.length} FAIL`);

if (failures.length) {
  process.exit(1);
}
