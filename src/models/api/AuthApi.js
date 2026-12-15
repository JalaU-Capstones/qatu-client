import { apiFetch } from './client.js';

/**
 * Builds the error thrown by the auth API from a backend error envelope,
 * preserving the backend `code`, HTTP status and response payload.
 *
 * @param {Object} data Parsed JSON response body.
 * @param {number} status HTTP status.
 * @param {string} fallbackMessage Message used when the body has none.
 * @returns {Error}
 */
function createAuthApiError(data, status, fallbackMessage) {
  const message =
    data?.error?.details?.[0]?.message || data?.error?.message || data?.message || fallbackMessage;
  const error = new Error(message);
  error.status = status;
  error.code = data?.error?.code;
  error.data = data;
  return error;
}

/**
 * API service for Authentication endpoints. All methods use `apiFetch`, so
 * session cookies are sent automatically and the explicit auth allowlist is
 * CSRF-exempt (except `POST /auth/reset-password`).
 */
export class AuthApi {
  /**
   * Registers a new buyer user account.
   *
   * @param {Object} payload
   * @param {string} payload.email
   * @param {string} payload.password
   * @param {string} payload.username
   * @param {string} [payload.full_name]
   * @returns {Promise<{ data: { user: Object, profile: Object, roles: Array }, meta: Object }>}
   */
  async register({ email, password, username, full_name }) {
    const response = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, username, full_name }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage =
        data?.error?.details?.[0]?.message ||
        data?.error?.message ||
        data?.message ||
        'Error en el registro';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  /**
   * Authenticates an existing user.
   *
   * @param {Object} credentials
   * @param {string} credentials.email
   * @param {string} credentials.password
   * @returns {Promise<{ data: { user: Object, profile: Object, roles: Array }, meta: Object }>}
   */
  async login({ email, password }) {
    const response = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage = data?.error?.message || data?.message || 'Credenciales inválidas';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  /**
   * Fetches the current authenticated user's profile and roles.
   *
   * @returns {Promise<{ data: { user: Object, profile: Object, roles: Array }, meta: Object }>}
   */
  async me() {
    const response = await apiFetch('/auth/me');

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage = data?.error?.message || data?.message || 'No se pudo cargar el usuario';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  /**
   * Refreshes the access token using the refresh_token cookie. Available for
   * explicit invocation; `apiFetch` handles the refresh-then-retry
   * automatically.
   *
   * @returns {Promise<{ data: { user: Object, profile: Object, roles: Array }, meta: Object }>}
   */
  async refresh() {
    const response = await apiFetch('/auth/refresh', { method: 'POST' });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage =
        data?.error?.message || data?.message || 'No se pudo refrescar la sesión';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  /**
   * Invalidates the current session on the server and clears the session
   * cookies. Returns 204 even when the session was already revoked.
   *
   * @returns {Promise<void>}
   */
  async logout() {
    const response = await apiFetch('/auth/logout', { method: 'POST' });
    if (!response.ok && response.status !== 204) {
      const data = await response.json().catch(() => ({}));
      const errorMessage = data?.error?.message || data?.message || 'No se pudo cerrar sesión';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = data;
      throw error;
    }
  }

  /**
   * Exchanges the short-lived Supabase OAuth tokens for the backend cookie
   * session.
   *
   * @param {string} accessToken
   * @param {string} refreshToken
   * @returns {Promise<{ data: { user: Object, profile: Object, roles: Array }, meta: Object }>}
   */
  async exchangeOAuthToken(accessToken, refreshToken) {
    const response = await apiFetch('/auth/oauth/exchange', {
      method: 'POST',
      body: JSON.stringify({ access_token: accessToken, refresh_token: refreshToken }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage = data?.error?.message || data?.message || 'Error en el handoff de OAuth';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  /**
   * Requests a password recovery email (ADR-022). The backend always answers
   * `200` with the same generic message, registered address or not.
   *
   * @param {string} email
   * @returns {Promise<{ data: { message: string }, meta: Object }>}
   */
  async requestPasswordRecovery(email) {
    const response = await apiFetch('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw createAuthApiError(data, response.status, 'No se pudo solicitar la recuperación');
    }

    return data;
  }

  /**
   * Exchanges the one-time recovery credential for a scoped recovery session.
   * The raw credential travels once, in the request body, and is never
   * persisted by the client.
   *
   * @param {Object} payload
   * @param {string} payload.token_hash
   * @param {'recovery'} [payload.type='recovery']
   * @returns {Promise<{ data: { recovery: boolean }, meta: Object }>}
   */
  async exchangePasswordRecovery({ token_hash, type = 'recovery' }) {
    const response = await apiFetch('/auth/recovery/exchange', {
      method: 'POST',
      body: JSON.stringify({ token_hash, type }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw createAuthApiError(data, response.status, 'El enlace no es válido o expiró');
    }

    return data;
  }

  /**
   * Sets a new password using the active recovery session. Requires the
   * `csrf_token` cookie (sent automatically as `X-CSRF-Token`).
   *
   * @param {Object} payload
   * @param {string} payload.new_password
   * @param {string} payload.confirm_password
   * @returns {Promise<{ data: { message: string }, meta: Object }>}
   */
  async resetPassword({ new_password, confirm_password }) {
    const response = await apiFetch('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ new_password, confirm_password }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw createAuthApiError(data, response.status, 'No se pudo actualizar la contraseña');
    }

    return data;
  }
}
