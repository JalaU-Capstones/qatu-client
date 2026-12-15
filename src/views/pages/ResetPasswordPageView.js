import {
  RESET_PASSWORD_INVALID_LINK_MESSAGE,
  RESET_PASSWORD_REQUIREMENTS_MESSAGE,
  RESET_PASSWORD_SUCCESS_MESSAGE,
  ResetPasswordViewModel,
} from '../../viewmodels/pages/ResetPasswordViewModel.js';
import { createAlert, createField, createRecoveryShell } from './recoveryShell.js';

const DEFAULT_REDIRECT_DELAY_MS = 1800;

/**
 * `/reset-password` page view (ADR-022 §callback).
 *
 * On mount it reads the recovery credential, scrubs it from the URL and
 * exchanges it through the backend. Only a valid exchange reveals the new
 * password form; invalid/expired/replayed links get an actionable error.
 */
export class ResetPasswordPageView {
  /**
   * @param {Object} [options]
   * @param {ResetPasswordViewModel} [options.viewModel]
   * @param {Function} [options.onNavigate] Path-based navigation callback.
   * @param {number} [options.redirectDelayMs=1800] Delay before redirecting after success.
   */
  constructor({ viewModel, onNavigate = null, redirectDelayMs = DEFAULT_REDIRECT_DELAY_MS } = {}) {
    this.onNavigate = onNavigate;
    this.viewModel = viewModel || new ResetPasswordViewModel({ onNavigate });
    this.redirectDelayMs = redirectDelayMs;

    this.element = null;
    this._unsubscribe = null;
    this._redirectTimer = null;
    this._redirectScheduled = false;

    this._exchangingPanel = null;
    this._invalidPanel = null;
    this._form = null;
    this._successPanel = null;
    this._submitButton = null;
    this._errorAlert = null;
    this._newPasswordInput = null;
    this._confirmPasswordInput = null;
    this._newPasswordError = null;
    this._confirmPasswordError = null;
    this._strengthMeter = null;
    this._strengthStatus = null;
  }

  /** @returns {HTMLElement} */
  render() {
    if (this.element) return this.element;

    const { section, card } = createRecoveryShell({
      title: 'Nueva contraseña',
      subtitle: 'Verifica el enlace y crea una contraseña segura para tu cuenta.',
      headline: 'Un enlace. Una nueva contraseña. Todo tuyo otra vez.',
      body: 'El enlace de recuperación es de un solo uso y se verifica en el servidor. Nunca se guarda en tu navegador.',
    });

    this._exchangingPanel = this._buildExchangingPanel();
    this._invalidPanel = this._buildInvalidPanel();
    this._form = this._buildForm();
    this._successPanel = this._buildSuccessPanel();

    card.append(this._exchangingPanel, this._invalidPanel, this._form, this._successPanel);

    this.element = section;
    this._update();
    return this.element;
  }

  /** @param {HTMLElement} container */
  mount(container) {
    this.render();
    container.appendChild(this.element);
    this._unsubscribe = this.viewModel.subscribe(() => this._update());
    void this.viewModel.start();
    return this.element;
  }

  destroy() {
    if (typeof this._unsubscribe === 'function') {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    this._cancelRedirect();
    this.element?.remove();
    this.element = null;
    this._redirectScheduled = false;
  }

  /** @private */
  _cancelRedirect() {
    if (this._redirectTimer) {
      clearTimeout(this._redirectTimer);
      this._redirectTimer = null;
    }
  }

  /** @private */
  _buildExchangingPanel() {
    const panel = document.createElement('div');
    panel.className = 'q-recovery-status';
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-live', 'polite');
    panel.hidden = true;

    const spinner = document.createElement('p');
    spinner.className = 'q-recovery-status__spinner';
    spinner.setAttribute('aria-hidden', 'true');
    spinner.textContent = '⏳';

    const text = document.createElement('p');
    text.textContent = 'Verificando tu enlace de recuperación…';

    panel.append(spinner, text);
    return panel;
  }

  /** @private */
  _buildInvalidPanel() {
    const panel = document.createElement('div');
    panel.className = 'q-recovery-status';
    panel.setAttribute('role', 'alert');
    panel.hidden = true;

    const icon = document.createElement('p');
    icon.className = 'q-recovery-status__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '⚠️';

    const title = document.createElement('p');
    title.className = 'q-auth__error';
    title.textContent = RESET_PASSWORD_INVALID_LINK_MESSAGE;

    const newLink = document.createElement('button');
    newLink.type = 'button';
    newLink.className = 'q-btn q-btn--primary q-btn--block q-btn--lg q-auth__submit';
    newLink.textContent = 'Solicitar un enlace nuevo';
    newLink.addEventListener('click', () => this.viewModel.requestNewLink());

    const login = document.createElement('button');
    login.type = 'button';
    login.className = 'q-auth__forgot';
    login.textContent = 'Volver a iniciar sesión';
    login.addEventListener('click', () => this.viewModel.goToLogin());

    panel.append(icon, title, newLink, login);
    return panel;
  }

  /** @private */
  _buildForm() {
    const form = document.createElement('form');
    form.className = 'q-auth__form q-reset-password-form';
    form.noValidate = true;
    form.hidden = true;

    const newPassword = createField({
      id: 'q-reset-new-password',
      label: 'Nueva contraseña',
      type: 'password',
      autocomplete: 'new-password',
      placeholder: '••••••••',
    });
    this._newPasswordInput = newPassword.input;

    this._strengthMeter = document.createElement('div');
    this._strengthMeter.className = 'q-auth__password-strength';
    this._strengthMeter.setAttribute('role', 'meter');
    this._strengthMeter.setAttribute('aria-label', 'Seguridad de la contraseña');
    this._strengthMeter.setAttribute('aria-valuemin', '0');
    this._strengthMeter.setAttribute('aria-valuemax', '4');
    this._strengthMeter.setAttribute('aria-valuenow', '0');
    this._strengthMeter.setAttribute('data-strength', 'empty');
    for (let index = 0; index < 4; index += 1) {
      const segment = document.createElement('span');
      segment.className = 'q-auth-password-strength__segment';
      this._strengthMeter.appendChild(segment);
    }
    this._strengthStatus = document.createElement('span');
    this._strengthStatus.className = 'q-sr-only q-auth-password-strength__status';
    this._strengthStatus.textContent = 'Sin contraseña';
    this._strengthMeter.appendChild(this._strengthStatus);

    const hint = document.createElement('p');
    hint.className = 'q-auth__password-hint';
    hint.id = 'q-reset-password-hint';
    hint.textContent = RESET_PASSWORD_REQUIREMENTS_MESSAGE;
    this._newPasswordInput.setAttribute('aria-describedby', 'q-reset-password-hint');

    this._newPasswordError = createAlert('q-reset-new-password-error');
    newPassword.field.append(this._strengthMeter, hint, this._newPasswordError);

    const confirmPassword = createField({
      id: 'q-reset-confirm-password',
      label: 'Confirmar contraseña',
      type: 'password',
      autocomplete: 'new-password',
      placeholder: '••••••••',
    });
    this._confirmPasswordInput = confirmPassword.input;
    this._confirmPasswordError = createAlert('q-reset-confirm-password-error');
    confirmPassword.field.appendChild(this._confirmPasswordError);

    this._errorAlert = createAlert('q-reset-password-error');

    this._submitButton = document.createElement('button');
    this._submitButton.type = 'submit';
    this._submitButton.className = 'q-btn q-btn--primary q-btn--block q-btn--lg q-auth__submit';
    this._submitButton.textContent = 'Actualizar contraseña';

    form.append(newPassword.field, confirmPassword.field, this._errorAlert, this._submitButton);

    this._newPasswordInput.addEventListener('input', (event) =>
      this.viewModel.setField('newPassword', event.target.value)
    );
    this._confirmPasswordInput.addEventListener('input', (event) =>
      this.viewModel.setField('confirmPassword', event.target.value)
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.viewModel.submit();
    });

    return form;
  }

  /** @private */
  _buildSuccessPanel() {
    const panel = document.createElement('div');
    panel.className = 'q-recovery-success';
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-live', 'polite');
    panel.hidden = true;

    const icon = document.createElement('p');
    icon.className = 'q-recovery-success__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '✅';

    const text = document.createElement('p');
    text.className = 'q-auth__success';
    text.textContent = RESET_PASSWORD_SUCCESS_MESSAGE;

    const login = document.createElement('button');
    login.type = 'button';
    login.className = 'q-btn q-btn--primary q-btn--block q-btn--lg q-auth__submit';
    login.textContent = 'Ir a iniciar sesión';
    login.addEventListener('click', () => {
      this._cancelRedirect();
      this.viewModel.goToLogin();
    });

    panel.append(icon, text, login);
    return panel;
  }

  /** @private */
  _update() {
    const viewModel = this.viewModel;

    if (this._exchangingPanel) this._exchangingPanel.hidden = !viewModel.isExchanging;
    if (this._invalidPanel) this._invalidPanel.hidden = !viewModel.isInvalid;
    if (this._form) this._form.hidden = !viewModel.isReady;
    if (this._successPanel) this._successPanel.hidden = !viewModel.isSuccess;

    if (this._errorAlert) {
      this._errorAlert.hidden = !viewModel.errorMessage;
      this._errorAlert.textContent = viewModel.errorMessage || '';
    }
    if (this._newPasswordError) {
      const message = viewModel.fieldErrors.newPassword || '';
      this._newPasswordError.hidden = !message;
      this._newPasswordError.textContent = message;
    }
    if (this._confirmPasswordError) {
      const message = viewModel.fieldErrors.confirmPassword || '';
      this._confirmPasswordError.hidden = !message;
      this._confirmPasswordError.textContent = message;
    }
    if (this._newPasswordInput) {
      this._newPasswordInput.disabled = viewModel.isSubmitting;
      this._newPasswordInput.setAttribute(
        'aria-invalid',
        String(Boolean(viewModel.fieldErrors.newPassword))
      );
    }
    if (this._confirmPasswordInput) {
      this._confirmPasswordInput.disabled = viewModel.isSubmitting;
      this._confirmPasswordInput.setAttribute(
        'aria-invalid',
        String(Boolean(viewModel.fieldErrors.confirmPassword))
      );
    }
    if (this._submitButton) {
      this._submitButton.disabled = viewModel.isSubmitting;
      this._submitButton.textContent = viewModel.isSubmitting
        ? 'Actualizando…'
        : 'Actualizar contraseña';
    }
    this._renderStrength();

    if (viewModel.isSuccess) this._scheduleRedirect();
  }

  /** @private */
  _renderStrength() {
    if (!this._strengthMeter) return;
    const strength = this.viewModel.passwordStrength;
    this._strengthMeter.dataset.strength = strength.level;
    this._strengthMeter.setAttribute('aria-valuenow', String(strength.score));
    this._strengthMeter.setAttribute('aria-valuetext', strength.label);
    Array.from(this._strengthMeter.querySelectorAll('.q-auth-password-strength__segment')).forEach(
      (segment, index) => {
        segment.classList.toggle('is-active', index < strength.score);
      }
    );
    if (this._strengthStatus) this._strengthStatus.textContent = strength.label;
  }

  /**
   * Redirects to /login shortly after the success confirmation, unless the
   * user navigates manually first.
   *
   * @private
   */
  _scheduleRedirect() {
    if (this._redirectScheduled) return;
    this._redirectScheduled = true;
    this._redirectTimer = setTimeout(() => {
      this._redirectTimer = null;
      this.viewModel.goToLogin();
    }, this.redirectDelayMs);
  }
}
