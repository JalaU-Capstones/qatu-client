import {
  FORGOT_PASSWORD_GENERIC_MESSAGE,
  ForgotPasswordViewModel,
} from '../../viewmodels/pages/ForgotPasswordViewModel.js';
import { createAlert, createField, createRecoveryShell } from './recoveryShell.js';

/**
 * `/forgot-password` page view (ADR-022 anti-enumeration).
 *
 * Mounts an email form, shows a loading state while the request is in flight
 * and replaces the form with the same generic acknowledgement for every
 * address, registered or not.
 */
export class ForgotPasswordPageView {
  /**
   * @param {Object} [options]
   * @param {ForgotPasswordViewModel} [options.viewModel]
   * @param {Function} [options.onNavigate] Path-based navigation callback.
   */
  constructor({ viewModel, onNavigate = null } = {}) {
    this.onNavigate = onNavigate;
    this.viewModel = viewModel || new ForgotPasswordViewModel({ onNavigate });
    this.element = null;
    this._unsubscribe = null;
    this._form = null;
    this._emailInput = null;
    this._submitButton = null;
    this._errorAlert = null;
    this._successPanel = null;
    this._successText = null;
  }

  /** @returns {HTMLElement} */
  render() {
    if (this.element) return this.element;

    const { section, card } = createRecoveryShell({
      title: 'Recuperar contraseña',
      subtitle: 'Ingresa el correo de tu cuenta y te enviaremos un enlace para restablecerla.',
      headline: 'Recupera el acceso sin perder tu historial.',
      body: 'Por tu seguridad, nunca confirmamos si un correo está registrado. Si coincide con una cuenta, recibirás el enlace en unos minutos.',
    });

    const form = document.createElement('form');
    form.className = 'q-auth__form q-forgot-password-form';
    form.noValidate = true;

    const { field, input } = createField({
      id: 'q-forgot-email',
      label: 'Correo electrónico',
      type: 'email',
      autocomplete: 'email',
      placeholder: 'hola@ejemplo.com',
    });
    input.setAttribute('aria-describedby', 'q-forgot-hint');
    this._emailInput = input;

    const hint = document.createElement('p');
    hint.className = 'q-auth__password-hint';
    hint.id = 'q-forgot-hint';
    hint.textContent = 'Usa el mismo correo con el que creaste tu cuenta.';

    this._errorAlert = createAlert('q-forgot-password-error');

    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'q-btn q-btn--primary q-btn--block q-btn--lg q-auth__submit';
    submit.textContent = 'Enviar enlace de recuperación';
    this._submitButton = submit;
    submit.disabled = true;

    const login = document.createElement('button');
    login.type = 'button';
    login.className = 'q-auth__forgot q-recovery-login-link';
    login.textContent = 'Volver a iniciar sesión';
    login.addEventListener('click', () => this.viewModel.goToLogin());

    form.append(field, hint, this._errorAlert, submit, login);

    this._successPanel = this._buildSuccessPanel();
    card.append(form, this._successPanel);
    this._form = form;

    input.addEventListener('input', (event) => this.viewModel.setEmail(event.target.value));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.viewModel.submit();
    });

    this.element = section;
    this._update();
    return this.element;
  }

  /** @param {HTMLElement} container */
  mount(container) {
    this.render();
    container.appendChild(this.element);
    this._unsubscribe = this.viewModel.subscribe(() => this._update());
    return this.element;
  }

  destroy() {
    if (typeof this._unsubscribe === 'function') {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    this.element?.remove();
    this.element = null;
    this._form = null;
    this._emailInput = null;
    this._submitButton = null;
    this._errorAlert = null;
    this._successPanel = null;
    this._successText = null;
  }

  /**
   * Builds the anti-enumeration acknowledgement panel.
   *
   * @returns {HTMLElement}
   * @private
   */
  _buildSuccessPanel() {
    const panel = document.createElement('div');
    panel.className = 'q-recovery-success';
    panel.hidden = true;
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-live', 'polite');

    const icon = document.createElement('p');
    icon.className = 'q-recovery-success__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '✉️';

    this._successText = document.createElement('p');
    this._successText.className = 'q-auth__success';
    this._successText.textContent = FORGOT_PASSWORD_GENERIC_MESSAGE;

    const login = document.createElement('button');
    login.type = 'button';
    login.className = 'q-btn q-btn--primary q-btn--block q-btn--lg q-auth__submit';
    login.textContent = 'Volver a iniciar sesión';
    login.addEventListener('click', () => this.viewModel.goToLogin());

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'q-auth__forgot';
    retry.textContent = 'Solicitar otro enlace';
    retry.addEventListener('click', () => this.viewModel.requestAgain());

    panel.append(icon, this._successText, login, retry);
    return panel;
  }

  /** @private */
  _update() {
    const viewModel = this.viewModel;

    if (this._form) {
      this._form.hidden = viewModel.submitted;
      this._form.classList.toggle('is-submitted', viewModel.submitted);
    }
    if (this._successPanel) {
      this._successPanel.hidden = !viewModel.submitted;
    }
    if (this._errorAlert) {
      this._errorAlert.hidden = !viewModel.errorMessage;
      this._errorAlert.textContent = viewModel.errorMessage || '';
    }
    if (this._submitButton) {
      this._submitButton.disabled = !viewModel.canSubmit || viewModel.submitted;
      this._submitButton.textContent = viewModel.isSubmitting
        ? 'Enviando…'
        : 'Enviar enlace de recuperación';
    }
    if (this._emailInput) {
      this._emailInput.disabled = viewModel.isSubmitting;
      const invalid = Boolean(viewModel.errorMessage);
      this._emailInput.setAttribute('aria-invalid', String(invalid));
    }
  }
}
