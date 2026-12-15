import { AuthApi } from '../../models/api/AuthApi.js';

/** Anti-enumeration copy: identical whether or not the email exists. */
export const FORGOT_PASSWORD_GENERIC_MESSAGE =
  'Si el correo electrónico está registrado, recibirás un enlace para restablecer tu contraseña.';

/** Rate-limit copy for `429 Too Many Requests`. */
export const FORGOT_PASSWORD_RATE_LIMIT_MESSAGE =
  'Demasiadas solicitudes de recuperación. Espera unos minutos antes de intentarlo de nuevo.';

/** Network/server fallback copy. */
export const FORGOT_PASSWORD_FAILURE_MESSAGE =
  'No pudimos procesar la solicitud. Revisa tu conexión e inténtalo de nuevo.';

/**
 * Validates an email address without a backtracking regex. The former
 * `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` pattern was flagged as a ReDoS hotspot by
 * static analysis, so this performs index lookups plus a single-character
 * whitespace probe (no quantifiers, therefore no backtracking).
 *
 * @param {string} email
 * @returns {boolean}
 */
function isValidEmail(email) {
  if (typeof email !== 'string' || email.length > 254 || /\s/.test(email)) {
    return false;
  }

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) {
    return false;
  }

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  const dotIndex = domain.lastIndexOf('.');

  return (
    local.length <= 64 &&
    dotIndex > 0 &&
    dotIndex < domain.length - 1 &&
    !domain.startsWith('.') &&
    !domain.endsWith('.')
  );
}

/**
 * ViewModel for the `/forgot-password` page (ADR-022).
 *
 * Collects the email, validates it locally, calls
 * `POST /v1/auth/forgot-password` and always surfaces the same generic
 * acknowledgement on success so the UI cannot be used to enumerate accounts.
 */
export class ForgotPasswordViewModel {
  /**
   * @param {Object} [options]
   * @param {AuthApi} [options.authApi]
   * @param {Function} [options.onNavigate] Navigation callback, e.g. router.navigate
   */
  constructor({ authApi = new AuthApi(), onNavigate = null } = {}) {
    this.authApi = authApi;
    this.onNavigate = onNavigate;

    this.email = '';
    this.isSubmitting = false;
    this.submitted = false;
    this.errorMessage = '';
    this.successMessage = '';

    this._listeners = new Set();
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _notify() {
    this._listeners.forEach((listener) => listener(this));
  }

  /**
   * Updates the email field and clears stale feedback.
   *
   * @param {string} value
   */
  setEmail(value) {
    this.email = typeof value === 'string' ? value : '';
    if (this.errorMessage) {
      this.errorMessage = '';
    }
    this._notify();
  }

  /** @returns {boolean} */
  get canSubmit() {
    return !this.isSubmitting && this.email.trim().length > 0;
  }

  /**
   * Validates and submits the recovery request.
   *
   * @returns {Promise<boolean>} `true` when the backend acknowledged the request.
   */
  async submit() {
    if (this.isSubmitting) return false;

    const email = this.email.trim();
    if (!isValidEmail(email)) {
      this.errorMessage = 'Ingresa un correo electrónico válido.';
      this.submitted = false;
      this._notify();
      return false;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this._notify();

    try {
      await this.authApi.requestPasswordRecovery(email);
      this.submitted = true;
      this.successMessage = FORGOT_PASSWORD_GENERIC_MESSAGE;
      return true;
    } catch (error) {
      this.submitted = false;
      this.successMessage = '';
      this.errorMessage = this._messageForError(error);
      return false;
    } finally {
      this.isSubmitting = false;
      this._notify();
    }
  }

  /**
   * Maps backend/network failures to user-facing copy without leaking whether
   * the address exists.
   *
   * @param {Error & { status?: number }} error
   * @returns {string}
   * @private
   */
  _messageForError(error) {
    if (error?.status === 429) return FORGOT_PASSWORD_RATE_LIMIT_MESSAGE;
    if (error?.status === 400) return 'Ingresa un correo electrónico válido.';
    return FORGOT_PASSWORD_FAILURE_MESSAGE;
  }

  /** Resets the form so the user can request another link. */
  requestAgain() {
    this.submitted = false;
    this.successMessage = '';
    this.errorMessage = '';
    this._notify();
  }

  /** Navigates back to `/login`. */
  goToLogin() {
    if (typeof this.onNavigate === 'function') {
      this.onNavigate('/login');
    }
  }
}
