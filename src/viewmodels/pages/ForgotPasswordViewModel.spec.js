import {
  FORGOT_PASSWORD_FAILURE_MESSAGE,
  FORGOT_PASSWORD_GENERIC_MESSAGE,
  FORGOT_PASSWORD_RATE_LIMIT_MESSAGE,
  ForgotPasswordViewModel,
} from './ForgotPasswordViewModel.js';

describe('ForgotPasswordViewModel', () => {
  let authApi;
  let onNavigate;
  let viewModel;

  beforeEach(() => {
    authApi = {
      requestPasswordRecovery: jasmine
        .createSpy('requestPasswordRecovery')
        .and.resolveTo({ data: { message: FORGOT_PASSWORD_GENERIC_MESSAGE } }),
    };
    onNavigate = jasmine.createSpy('onNavigate');
    viewModel = new ForgotPasswordViewModel({ authApi, onNavigate });
  });

  it('starts empty and cannot submit', () => {
    expect(viewModel.email).toBe('');
    expect(viewModel.isSubmitting).toBe(false);
    expect(viewModel.submitted).toBe(false);
    expect(viewModel.canSubmit).toBe(false);
  });

  it('setEmail updates the field, clears the error and notifies subscribers', () => {
    const listener = jasmine.createSpy('listener');
    viewModel.subscribe(listener);
    viewModel.errorMessage = 'stale';

    viewModel.setEmail('buyer@example.com');

    expect(viewModel.email).toBe('buyer@example.com');
    expect(viewModel.errorMessage).toBe('');
    expect(viewModel.canSubmit).toBe(true);
    expect(listener).toHaveBeenCalledWith(viewModel);
  });

  it('treats non-string input as an empty email', () => {
    viewModel.setEmail(null);
    expect(viewModel.email).toBe('');
  });

  it('rejects an invalid email locally without calling the API', async () => {
    viewModel.setEmail('not-an-email');

    const result = await viewModel.submit();

    expect(result).toBeFalse();
    expect(viewModel.errorMessage).toBe('Ingresa un correo electrónico válido.');
    expect(authApi.requestPasswordRecovery).not.toHaveBeenCalled();
  });

  it('trims the email before sending it', async () => {
    viewModel.setEmail('  buyer@example.com  ');

    await viewModel.submit();

    expect(authApi.requestPasswordRecovery).toHaveBeenCalledWith('buyer@example.com');
  });

  it('shows the generic anti-enumeration success message', async () => {
    viewModel.setEmail('buyer@example.com');

    const result = await viewModel.submit();

    expect(result).toBeTrue();
    expect(viewModel.submitted).toBeTrue();
    expect(viewModel.successMessage).toBe(FORGOT_PASSWORD_GENERIC_MESSAGE);
    expect(viewModel.isSubmitting).toBeFalse();
    expect(viewModel.errorMessage).toBe('');
  });

  it('uses the rate-limit copy on 429 without revealing account state', async () => {
    authApi.requestPasswordRecovery.and.rejectWith(
      Object.assign(new Error('Too many requests'), { status: 429 })
    );
    viewModel.setEmail('buyer@example.com');

    await viewModel.submit();

    expect(viewModel.errorMessage).toBe(FORGOT_PASSWORD_RATE_LIMIT_MESSAGE);
    expect(viewModel.submitted).toBeFalse();
  });

  it('uses validation copy on 400', async () => {
    authApi.requestPasswordRecovery.and.rejectWith(
      Object.assign(new Error('Bad request'), { status: 400 })
    );
    viewModel.setEmail('buyer@example.com');

    await viewModel.submit();

    expect(viewModel.errorMessage).toBe('Ingresa un correo electrónico válido.');
  });

  it('uses a network fallback for unknown failures', async () => {
    authApi.requestPasswordRecovery.and.rejectWith(new Error('offline'));
    viewModel.setEmail('buyer@example.com');

    await viewModel.submit();

    expect(viewModel.errorMessage).toBe(FORGOT_PASSWORD_FAILURE_MESSAGE);
  });

  it('ignores concurrent submissions', async () => {
    let resolveRequest;
    authApi.requestPasswordRecovery.and.returnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );
    viewModel.setEmail('buyer@example.com');

    const first = viewModel.submit();
    const second = await viewModel.submit();
    expect(second).toBeFalse();

    resolveRequest({});
    expect(await first).toBeTrue();
    expect(authApi.requestPasswordRecovery).toHaveBeenCalledTimes(1);
  });

  it('requestAgain resets the acknowledgement and clears feedback', async () => {
    viewModel.setEmail('buyer@example.com');
    await viewModel.submit();
    viewModel.errorMessage = 'stale';

    viewModel.requestAgain();

    expect(viewModel.submitted).toBeFalse();
    expect(viewModel.successMessage).toBe('');
    expect(viewModel.errorMessage).toBe('');
  });

  it('goToLogin delegates to onNavigate', () => {
    viewModel.goToLogin();
    expect(onNavigate).toHaveBeenCalledWith('/login');
  });

  it('goToLogin is a no-op without a navigation callback', () => {
    const isolated = new ForgotPasswordViewModel({ authApi });
    expect(() => isolated.goToLogin()).not.toThrow();
  });

  it('unsubscribe stops notifications', () => {
    const listener = jasmine.createSpy('listener');
    const unsubscribe = viewModel.subscribe(listener);

    unsubscribe();
    viewModel.setEmail('buyer@example.com');

    expect(listener).not.toHaveBeenCalled();
  });
});
