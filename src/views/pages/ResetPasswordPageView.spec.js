import { ResetPasswordViewModel } from '../../viewmodels/pages/ResetPasswordViewModel.js';
import { ResetPasswordPageView } from './ResetPasswordPageView.js';

describe('ResetPasswordPageView', () => {
  let container;
  let authApi;
  let onNavigate;
  let replaceUrl;
  let location;
  let viewModel;

  const flush = async () => {
    for (let index = 0; index < 6; index += 1) {
      await Promise.resolve();
    }
  };

  function buildView(options = {}) {
    viewModel = new ResetPasswordViewModel({
      authApi,
      onNavigate,
      replaceUrl,
      getLocation: () => location,
    });
    const view = new ResetPasswordPageView({ viewModel, onNavigate, ...options });
    view.mount(container);
    return view;
  }

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    authApi = {
      exchangePasswordRecovery: jasmine
        .createSpy('exchangePasswordRecovery')
        .and.resolveTo({ data: { recovery: true } }),
      resetPassword: jasmine.createSpy('resetPassword').and.resolveTo({ data: { message: 'ok' } }),
    };
    onNavigate = jasmine.createSpy('onNavigate');
    replaceUrl = jasmine.createSpy('replaceUrl');
    location = { search: '?token_hash=unit-test-token-hash&type=recovery', hash: '' };
  });

  afterEach(() => {
    try {
      jasmine.clock().uninstall();
    } catch {
      // Clock was not installed for this spec.
    }
  });

  it('exchanges the credential, scrubs the URL and shows the password form', async () => {
    const view = buildView();
    expect(container.querySelector('.q-recovery-status').hidden).toBeFalse();

    await flush();

    expect(replaceUrl).toHaveBeenCalledBefore(authApi.exchangePasswordRecovery);
    expect(authApi.exchangePasswordRecovery).toHaveBeenCalledWith({
      token_hash: 'unit-test-token-hash',
      type: 'recovery',
    });
    const form = container.querySelector('.q-reset-password-form');
    expect(form.hidden).toBeFalse();
    expect(container.querySelector('.q-recovery-status').hidden).toBeTrue();
    expect(container.querySelector('#q-reset-new-password')).not.toBeNull();
    expect(container.querySelector('#q-reset-confirm-password')).not.toBeNull();
    view.destroy();
  });

  it('uses the hash callback format and keeps the auth card contract', async () => {
    location = { search: '', hash: '#token_hash=hash-token&type=recovery' };
    const view = buildView();

    await flush();

    expect(authApi.exchangePasswordRecovery).toHaveBeenCalledWith({
      token_hash: 'hash-token',
      type: 'recovery',
    });
    expect(
      container.querySelector('.q-auth__card').classList.contains('q-glass-panel')
    ).toBeFalse();
    view.destroy();
  });

  it('shows an invalid-link state with recovery actions', async () => {
    location = { search: '?type=recovery', hash: '' };
    const view = buildView();
    await flush();

    const invalid = container.querySelectorAll('.q-recovery-status')[1];
    expect(invalid.hidden).toBeFalse();
    expect(invalid.textContent).toContain('no es válido');

    invalid.querySelector('.q-btn').click();
    expect(onNavigate).toHaveBeenCalledWith('/forgot-password');

    invalid.querySelector('.q-auth__forgot').click();
    expect(onNavigate).toHaveBeenCalledWith('/login');
    view.destroy();
  });

  it('rejects a callback error without calling the exchange', async () => {
    location = { search: '?error=access_denied', hash: '' };
    const view = buildView();
    await flush();

    expect(authApi.exchangePasswordRecovery).not.toHaveBeenCalled();
    expect(container.querySelectorAll('.q-recovery-status')[1].hidden).toBeFalse();
    view.destroy();
  });

  it('submits the new password and shows the success confirmation', async () => {
    jasmine.clock().install();
    const view = buildView({ redirectDelayMs: 5000 });
    await flush();

    const password = container.querySelector('#q-reset-new-password');
    password.value = 'NewStrongPassword456!';
    password.dispatchEvent(new Event('input'));
    const confirm = container.querySelector('#q-reset-confirm-password');
    confirm.value = 'NewStrongPassword456!';
    confirm.dispatchEvent(new Event('input'));

    container
      .querySelector('.q-reset-password-form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();

    expect(authApi.resetPassword).toHaveBeenCalledWith({
      new_password: 'NewStrongPassword456!',
      confirm_password: 'NewStrongPassword456!',
    });
    const success = container.querySelector('.q-recovery-success');
    expect(success.hidden).toBeFalse();
    expect(success.textContent).toContain('actualizó correctamente');
    expect(container.querySelector('.q-reset-password-form').hidden).toBeTrue();

    jasmine.clock().tick(5000);
    expect(onNavigate).toHaveBeenCalledWith('/login');
    view.destroy();
  });

  it('does not redirect before the configured delay', async () => {
    jasmine.clock().install();
    const view = buildView({ redirectDelayMs: 5000 });
    await flush();

    container.querySelector('#q-reset-new-password').value = 'NewStrongPassword456!';
    container.querySelector('#q-reset-new-password').dispatchEvent(new Event('input'));
    container.querySelector('#q-reset-confirm-password').value = 'NewStrongPassword456!';
    container.querySelector('#q-reset-confirm-password').dispatchEvent(new Event('input'));
    container
      .querySelector('.q-reset-password-form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();

    jasmine.clock().tick(1000);
    expect(onNavigate).not.toHaveBeenCalled();
    view.destroy();
    // destroy() must clear the pending redirect timer.
    jasmine.clock().tick(10000);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('renders field validation errors returned by the viewmodel', async () => {
    const view = buildView();
    await flush();

    container
      .querySelector('.q-reset-password-form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();

    expect(container.querySelector('.q-reset-new-password-error').hidden).toBeFalse();
    expect(container.querySelector('.q-reset-confirm-password-error').hidden).toBeFalse();
    expect(authApi.resetPassword).not.toHaveBeenCalled();
    view.destroy();
  });

  it('blocks the success redirect when the user navigates manually first', async () => {
    jasmine.clock().install();
    const view = buildView({ redirectDelayMs: 5000 });
    await flush();

    container.querySelector('#q-reset-new-password').value = 'NewStrongPassword456!';
    container.querySelector('#q-reset-new-password').dispatchEvent(new Event('input'));
    container.querySelector('#q-reset-confirm-password').value = 'NewStrongPassword456!';
    container.querySelector('#q-reset-confirm-password').dispatchEvent(new Event('input'));
    container
      .querySelector('.q-reset-password-form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();

    container.querySelector('.q-recovery-success .q-btn').click();
    expect(onNavigate).toHaveBeenCalledWith('/login');

    onNavigate.calls.reset();
    jasmine.clock().tick(5000);
    expect(onNavigate).not.toHaveBeenCalled();
    view.destroy();
  });

  it('renders an error alert when the reset fails', async () => {
    authApi.resetPassword.and.rejectWith(Object.assign(new Error('expired'), { status: 401 }));
    const view = buildView();
    await flush();

    container.querySelector('#q-reset-new-password').value = 'NewStrongPassword456!';
    container.querySelector('#q-reset-new-password').dispatchEvent(new Event('input'));
    container.querySelector('#q-reset-confirm-password').value = 'NewStrongPassword456!';
    container.querySelector('#q-reset-confirm-password').dispatchEvent(new Event('input'));
    container
      .querySelector('.q-reset-password-form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();

    const alert = container.querySelector('.q-reset-password-error');
    expect(alert.hidden).toBeFalse();
    expect(alert.textContent).toContain('expiró');
    expect(container.querySelector('.q-recovery-success').hidden).toBeTrue();
    view.destroy();
  });

  it('updates the password strength meter and aria attributes', async () => {
    const view = buildView();
    await flush();

    const meter = container.querySelector('[role="meter"]');
    const password = container.querySelector('#q-reset-new-password');

    password.value = 'short';
    password.dispatchEvent(new Event('input'));
    expect(meter.getAttribute('data-strength')).toBe('weak');

    password.value = 'Password1!';
    password.dispatchEvent(new Event('input'));
    expect(meter.getAttribute('data-strength')).toBe('strong');
    expect(meter.getAttribute('aria-valuenow')).toBe('4');
    expect(meter.querySelectorAll('.is-active').length).toBe(4);
    view.destroy();
  });

  it('disables the form controls while submitting', async () => {
    let resolveReset;
    authApi.resetPassword.and.returnValue(
      new Promise((resolve) => {
        resolveReset = resolve;
      })
    );
    const view = buildView();
    await flush();

    container.querySelector('#q-reset-new-password').value = 'NewStrongPassword456!';
    container.querySelector('#q-reset-new-password').dispatchEvent(new Event('input'));
    container.querySelector('#q-reset-confirm-password').value = 'NewStrongPassword456!';
    container.querySelector('#q-reset-confirm-password').dispatchEvent(new Event('input'));
    container
      .querySelector('.q-reset-password-form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await Promise.resolve();

    expect(container.querySelector('#q-reset-new-password').disabled).toBeTrue();
    expect(container.querySelector('button[type="submit"]').textContent).toBe('Actualizando…');

    resolveReset({});
    await flush();
    view.destroy();
  });

  it('mount is idempotent: render twice keeps a single shell and destroy cleans up', async () => {
    const view = buildView();
    await flush();
    const section = view.render();
    expect(container.querySelectorAll('.q-recovery-page').length).toBe(1);
    expect(section).toBe(view.element);

    view.destroy();
    expect(container.children.length).toBe(0);
    expect(view.element).toBeNull();
  });
});
