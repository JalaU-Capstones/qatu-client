import {
  FORGOT_PASSWORD_GENERIC_MESSAGE,
  FORGOT_PASSWORD_RATE_LIMIT_MESSAGE,
  ForgotPasswordViewModel,
} from '../../viewmodels/pages/ForgotPasswordViewModel.js';
import { ForgotPasswordPageView } from './ForgotPasswordPageView.js';

describe('ForgotPasswordPageView', () => {
  let container;
  let authApi;
  let onNavigate;
  let view;

  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    authApi = {
      requestPasswordRecovery: jasmine
        .createSpy('requestPasswordRecovery')
        .and.resolveTo({ data: { message: FORGOT_PASSWORD_GENERIC_MESSAGE } }),
    };
    onNavigate = jasmine.createSpy('onNavigate');
    view = new ForgotPasswordPageView({
      viewModel: new ForgotPasswordViewModel({ authApi, onNavigate }),
    });
  });

  afterEach(() => {
    view.destroy();
    container.remove();
  });

  it('renders the recovery form with a disabled submit until an email is typed', () => {
    view.mount(container);

    const input = container.querySelector('#q-forgot-email');
    const submit = container.querySelector('button[type="submit"]');

    expect(input).not.toBeNull();
    expect(input.type).toBe('email');
    expect(input.autocomplete).toBe('email');
    expect(container.querySelector('label[for="q-forgot-email"]').textContent).toBe(
      'Correo electrónico'
    );
    expect(submit.disabled).toBeTrue();
    expect(container.querySelector('.q-recovery-success').hidden).toBeTrue();
    expect(
      container.querySelector('.q-auth__card').classList.contains('q-glass-panel')
    ).toBeFalse();
    expect(container.querySelector('.q-recovery-login-link').textContent).toBe(
      'Volver a iniciar sesión'
    );
  });

  it('offers a secondary link back to login before submitting', () => {
    view.mount(container);

    container.querySelector('.q-recovery-login-link').click();

    expect(onNavigate).toHaveBeenCalledWith('/login');
  });

  it('sends the email and replaces the form with the generic acknowledgement', async () => {
    view.mount(container);
    const input = container.querySelector('#q-forgot-email');
    input.value = 'buyer@example.com';
    input.dispatchEvent(new Event('input'));

    const submit = container.querySelector('button[type="submit"]');
    expect(submit.disabled).toBeFalse();
    submit.click();
    await tick();

    expect(authApi.requestPasswordRecovery).toHaveBeenCalledWith('buyer@example.com');
    expect(container.querySelector('form').hidden).toBeTrue();
    const success = container.querySelector('.q-recovery-success');
    expect(success.hidden).toBeFalse();
    expect(success.textContent).toContain(FORGOT_PASSWORD_GENERIC_MESSAGE);
  });

  it('shows a loading label while the request is in flight', async () => {
    let resolveRequest;
    authApi.requestPasswordRecovery.and.returnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );
    view.mount(container);
    const input = container.querySelector('#q-forgot-email');
    input.value = 'buyer@example.com';
    input.dispatchEvent(new Event('input'));
    container.querySelector('button[type="submit"]').click();

    await Promise.resolve();

    const submit = container.querySelector('button[type="submit"]');
    expect(submit.textContent).toBe('Enviando…');
    expect(submit.disabled).toBeTrue();
    expect(input.disabled).toBeTrue();

    resolveRequest({});
    await tick();
    expect(container.querySelector('button[type="submit"]').textContent).toBe(
      'Enviar enlace de recuperación'
    );
  });

  it('renders an invalid-email error without calling the API', async () => {
    view.mount(container);
    const input = container.querySelector('#q-forgot-email');
    input.value = 'not-an-email';
    input.dispatchEvent(new Event('input'));
    container.querySelector('button[type="submit"]').click();
    await tick();

    const alert = container.querySelector('.q-forgot-password-error');
    expect(alert.hidden).toBeFalse();
    expect(alert.textContent).toBe('Ingresa un correo electrónico válido.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(authApi.requestPasswordRecovery).not.toHaveBeenCalled();
  });

  it('renders the rate-limit copy on 429', async () => {
    authApi.requestPasswordRecovery.and.rejectWith(
      Object.assign(new Error('Too many requests'), { status: 429 })
    );
    view.mount(container);
    const input = container.querySelector('#q-forgot-email');
    input.value = 'buyer@example.com';
    input.dispatchEvent(new Event('input'));
    container.querySelector('button[type="submit"]').click();
    await tick();

    expect(container.querySelector('.q-forgot-password-error').textContent).toBe(
      FORGOT_PASSWORD_RATE_LIMIT_MESSAGE
    );
    expect(container.querySelector('.q-recovery-success').hidden).toBeTrue();
  });

  it('navigates back to login and allows requesting another link', async () => {
    view.mount(container);
    const input = container.querySelector('#q-forgot-email');
    input.value = 'buyer@example.com';
    input.dispatchEvent(new Event('input'));
    container.querySelector('button[type="submit"]').click();
    await tick();

    const success = container.querySelector('.q-recovery-success');
    success.querySelector('.q-btn').click();
    expect(onNavigate).toHaveBeenCalledWith('/login');

    success.querySelector('.q-auth__forgot').click();
    expect(container.querySelector('form').hidden).toBeFalse();
    expect(success.hidden).toBeTrue();
  });

  it('render is idempotent and destroy removes the element', () => {
    const first = view.render();
    expect(view.render()).toBe(first);

    view.mount(container);
    view.destroy();

    expect(container.children.length).toBe(0);
    expect(view.element).toBeNull();
  });

  it('ignores input events on the disabled field while submitting', async () => {
    let resolveRequest;
    authApi.requestPasswordRecovery.and.returnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );
    view.mount(container);
    const input = container.querySelector('#q-forgot-email');
    input.value = 'buyer@example.com';
    input.dispatchEvent(new Event('input'));
    container.querySelector('button[type="submit"]').click();
    await Promise.resolve();

    expect(() => view.viewModel.setEmail('other@example.com')).not.toThrow();
    resolveRequest({});
    await tick();
    expect(view.viewModel.email).toBe('other@example.com');
  });
});
