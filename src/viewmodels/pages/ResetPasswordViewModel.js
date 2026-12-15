import { AuthApi } from '../../models/api/AuthApi.js';

/** Copy shown when the recovery credential is missing, expired or replayed. */
export const RESET_PASSWORD_INVALID_LINK_MESSAGE =
  'El enlace de recuperación no es válido o ya expiró. Solicita uno nuevo para continuar.';

/** Copy shown after a successful password change. */
export const RESET_PASSWORD_SUCCESS_MESSAGE =
  'Tu contraseña se actualizó correctamente. Inicia sesión con tu nueva contraseña.';

/** Domain password policy copy (mirrors the backend `Password` value object). */
export const RESET_PASSWORD_REQUIREMENTS_MESSAGE =
  'La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula, un número y un carácter especial.';

/** Recovery session expired while the user was on the form. */
export const RESET_PASSWORD_SESSION_EXPIRED_MESSAGE =
  'Tu sesión de recuperación expiró. Solicita un enlace nuevo para continuar.';

/**
 * ADR-022 §callback: the SPA reads the recovery credential from the query
 * string (or hash fragment), strips it from the address bar immediately and
 * only then exchanges it server-side. The credential is never written to
 * `localStorage`/`sessionStorage` and is held in a local variable for the
 * duration of the exchange call only.
 */
export class ResetPasswordViewModel {
  /**
   * @param {Object} [options]
   * @param {AuthApi} [options.authApi]
   * @param {Function} [options.onNavigate] Navigation callback, e.g. router.navigate
   * @param {Function} [options.replaceUrl] URL cleanup hook (injectable for specs)
   * @param {Function} [options.getLocation] Location source (injectable for specs)
   */
  constructor({
    authApi = new AuthApi(),
    onNavigate = null,
    replaceUrl = () => window.history.replaceState({}, document.title, '/reset-password'),
    getLocation = () => ({ search: window.location.search, hash: window.location.hash }),
  } = {}) {
    this.authApi = authApi;
    this.onNavigate = onNavigate;
    this._replaceUrl = replaceUrl;
    this._getLocation = getLocation;

    /** @type {'idle'|'exchanging'|'ready'|'invalid'|'success'} */
    this.status = 'idle';
    this.errorMessage = '';
    this.invalidReason = '';
    this.isSubmitting = false;

    this.form = {
      newPassword: '',
      confirmPassword: '',
    };
    this.fieldErrors = {};

    this._started = false;
    this._listeners = new Set();
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _notify() {
    this._listeners.forEach((listener) => listener(this));
  }

  get isExchanging() {
    return this.status === 'exchanging';
  }

  get isInvalid() {
    return this.status === 'invalid';
  }

  get isReady() {
    return this.status === 'ready';
  }

  get isSuccess() {
    return this.status === 'success';
  }

  /** @returns {{ score: number, label: string, level: string }} */
  get passwordStrength() {
    const password = this.form.newPassword;
    if (!password) return { score: 0, label: 'Sin contraseña', level: 'empty' };
    if (password.length < 8) return { score: 1, label: 'Débil', level: 'weak' };
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasDigit = /\d/.test(password);
    const hasSpecial = /[^A-Za-z0-9]/.test(password);
    if (hasUpper && hasLower && hasDigit && hasSpecial) {
      return { score: 4, label: 'Fuerte', level: 'strong' };
    }
    if (hasUpper && hasDigit) {
      return { score: 3, label: 'Buena', level: 'good' };
    }
    return { score: 2, label: 'Regular', level: 'fair' };
  }

  /**
   * Reads the callback parameters, scrubs the URL and exchanges the
   * credential. Safe to call more than once (the exchange runs once).
   *
   * @returns {Promise<void>}
   */
  async start() {
    if (this._started) return;
    this._started = true;

    const { tokenHash, type, callbackError } = this._readCallbackParams();

    // Scrub the address bar before any network call, so the credential never
    // survives in history, screenshots or copied URLs.
    try {
      this._replaceUrl();
    } catch {
      // URL cleanup is best-effort; never block the exchange.
    }

    if (callbackError) {
      this._markInvalid('callback_error');
      return;
    }
    if (!tokenHash || type !== 'recovery') {
      this._markInvalid('missing_token');
      return;
    }

    this.status = 'exchanging';
    this._notify();

    try {
      await this.authApi.exchangePasswordRecovery({ token_hash: tokenHash, type: 'recovery' });
      this.status = 'ready';
      this._notify();
    } catch (error) {
      this._markInvalid(this._reasonForExchangeError(error));
    }
  }

  /**
   * Extracts the recovery credential without persisting it.
   *
   * @returns {{ tokenHash: string, type: string, callbackError: string }}
   * @private
   */
  _readCallbackParams() {
    const location = this._getLocation() || {};
    const searchParams = new URLSearchParams(location.search || '');
    const hashParams = new URLSearchParams(String(location.hash || '').replace(/^#/, ''));
    const read = (name) => searchParams.get(name) ?? hashParams.get(name);

    return {
      tokenHash: read('token_hash') || '',
      type: read('type') || '',
      callbackError: read('error') || read('error_code') || '',
    };
  }

  /**
   * Maps exchange failures to an internal reason code (never the raw token).
   *
   * @param {Error & { status?: number, code?: string }} error
   * @returns {string}
   * @private
   */
  _reasonForExchangeError(error) {
    if (error?.code === 'INVALID_OR_EXPIRED_RECOVERY_TOKEN' || error?.status === 401) {
      return 'expired_or_replayed';
    }
    return 'exchange_failed';
  }

  /** @param {string} reason @private */
  _markInvalid(reason) {
    this.status = 'invalid';
    this.invalidReason = reason;
    this._notify();
  }

  /**
   * Updates a form field and clears its validation message.
   *
   * @param {'newPassword'|'confirmPassword'} field
   * @param {string} value
   */
  setField(field, value) {
    if (!(field in this.form)) return;
    this.form[field] = typeof value === 'string' ? value : '';
    if (this.fieldErrors[field]) {
      const next = { ...this.fieldErrors };
      delete next[field];
      this.fieldErrors = next;
    }
    if (this.errorMessage) this.errorMessage = '';
    this._notify();
  }

  /**
   * Validates the password pair against the domain policy.
   *
   * @returns {boolean}
   * @private
   */
  _validate() {
    const errors = {};
    const { newPassword, confirmPassword } = this.form;

    if (!newPassword) {
      errors.newPassword = 'Ingresa tu nueva contraseña.';
    } else if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^A-Za-z0-9]/.test(newPassword)
    ) {
      errors.newPassword = RESET_PASSWORD_REQUIREMENTS_MESSAGE;
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Confirma tu nueva contraseña.';
    } else if (confirmPassword !== newPassword) {
      errors.confirmPassword = 'Las contraseñas no coinciden.';
    }

    this.fieldErrors = errors;
    return Object.keys(errors).length === 0;
  }

  /**
   * Submits the new password through the recovery session.
   *
   * @returns {Promise<boolean>}
   */
  async submit() {
    if (this.status !== 'ready' || this.isSubmitting) return false;

    if (!this._validate()) {
      this._notify();
      return false;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this._notify();

    try {
      await this.authApi.resetPassword({
        new_password: this.form.newPassword,
        confirm_password: this.form.confirmPassword,
      });
      this.status = 'success';
      // Drop the plaintext password from memory as soon as the backend accepts it.
      this.form = { newPassword: '', confirmPassword: '' };
      this.fieldErrors = {};
      return true;
    } catch (error) {
      this.errorMessage = this._messageForResetError(error);
      return false;
    } finally {
      this.isSubmitting = false;
      this._notify();
    }
  }

  /**
   * @param {Error & { status?: number }} error
   * @returns {string}
   * @private
   */
  _messageForResetError(error) {
    if (error?.status === 401) return RESET_PASSWORD_SESSION_EXPIRED_MESSAGE;
    if (error?.status === 429) {
      return 'Demasiadas solicitudes. Espera unos minutos antes de intentarlo de nuevo.';
    }
    return 'No pudimos actualizar tu contraseña. Inténtalo de nuevo.';
  }

  /** Navigates to `/login`. */
  goToLogin() {
    if (typeof this.onNavigate === 'function') {
      this.onNavigate('/login');
    }
  }

  /** Navigates to `/forgot-password` to request a fresh link. */
  requestNewLink() {
    if (typeof this.onNavigate === 'function') {
      this.onNavigate('/forgot-password');
    }
  }
}
