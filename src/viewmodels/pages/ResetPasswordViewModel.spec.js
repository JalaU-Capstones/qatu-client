import {
  RESET_PASSWORD_INVALID_LINK_MESSAGE,
  RESET_PASSWORD_REQUIREMENTS_MESSAGE,
  RESET_PASSWORD_SESSION_EXPIRED_MESSAGE,
  ResetPasswordViewModel,
} from './ResetPasswordViewModel.js';

function buildViewModel(overrides = {}) {
  const authApi = {
    exchangePasswordRecovery: jasmine
      .createSpy('exchangePasswordRecovery')
      .and.resolveTo({ data: { recovery: true } }),
    resetPassword: jasmine.createSpy('resetPassword').and.resolveTo({ data: { message: 'ok' } }),
  };
  const onNavigate = jasmine.createSpy('onNavigate');
  const replaceUrl = jasmine.createSpy('replaceUrl');
  const location = {
    search: '?token_hash=unit-test-token-hash&type=recovery',
    hash: '',
  };

  const viewModel = new ResetPasswordViewModel({
    authApi,
    onNavigate,
    replaceUrl,
    getLocation: () => location,
    ...overrides,
  });

  return { viewModel, authApi, onNavigate, replaceUrl, location };
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('ResetPasswordViewModel', () => {
  describe('start / credential exchange', () => {
    it('scrubs the URL before exchanging and never stores the token', async () => {
      const { viewModel, authApi, replaceUrl } = buildViewModel();

      const pending = viewModel.start();
      expect(viewModel.isExchanging).toBeTrue();
      await pending;

      expect(replaceUrl).toHaveBeenCalledTimes(1);
      expect(replaceUrl).toHaveBeenCalledBefore(authApi.exchangePasswordRecovery);
      expect(authApi.exchangePasswordRecovery).toHaveBeenCalledWith({
        token_hash: 'unit-test-token-hash',
        type: 'recovery',
      });
      expect(viewModel.isReady).toBeTrue();
      expect(JSON.stringify(viewModel)).not.toContain('unit-test-token-hash');
    });

    it('reads the credential from the hash fragment as well', async () => {
      const { viewModel, authApi, location } = buildViewModel();
      location.search = '';
      location.hash = '#token_hash=hash-token-value&type=recovery';

      await viewModel.start();

      expect(authApi.exchangePasswordRecovery).toHaveBeenCalledWith({
        token_hash: 'hash-token-value',
        type: 'recovery',
      });
    });

    it('runs the exchange only once even if start is called twice', async () => {
      const { viewModel, authApi, replaceUrl } = buildViewModel();

      await viewModel.start();
      await viewModel.start();

      expect(authApi.exchangePasswordRecovery).toHaveBeenCalledTimes(1);
      expect(replaceUrl).toHaveBeenCalledTimes(1);
    });

    it('marks the link invalid when token_hash is missing', async () => {
      const { viewModel, authApi, replaceUrl, location } = buildViewModel();
      location.search = '?type=recovery';

      await viewModel.start();

      expect(viewModel.isInvalid).toBeTrue();
      expect(viewModel.invalidReason).toBe('missing_token');
      expect(authApi.exchangePasswordRecovery).not.toHaveBeenCalled();
      expect(replaceUrl).toHaveBeenCalledTimes(1);
    });

    it('rejects recovery types other than type=recovery', async () => {
      const { viewModel, authApi, location } = buildViewModel();
      location.search = '?token_hash=unit-test-token-hash&type=signup';

      await viewModel.start();

      expect(viewModel.invalidReason).toBe('missing_token');
      expect(authApi.exchangePasswordRecovery).not.toHaveBeenCalled();
    });

    it('honours callback error params without calling the API', async () => {
      const { viewModel, authApi, location } = buildViewModel();
      location.search = '?error=access_denied&error_description=expired';

      await viewModel.start();

      expect(viewModel.isInvalid).toBeTrue();
      expect(viewModel.invalidReason).toBe('callback_error');
      expect(authApi.exchangePasswordRecovery).not.toHaveBeenCalled();
    });

    it('maps expired or replayed credentials to an invalid link state', async () => {
      const { viewModel, authApi } = buildViewModel();
      authApi.exchangePasswordRecovery.and.rejectWith(
        Object.assign(new Error('Invalid or expired recovery token'), {
          status: 401,
          code: 'INVALID_OR_EXPIRED_RECOVERY_TOKEN',
        })
      );

      await viewModel.start();

      expect(viewModel.isInvalid).toBeTrue();
      expect(viewModel.invalidReason).toBe('expired_or_replayed');
    });

    it('maps any other exchange failure to exchange_failed', async () => {
      const { viewModel, authApi } = buildViewModel();
      authApi.exchangePasswordRecovery.and.rejectWith(new Error('network down'));

      await viewModel.start();

      expect(viewModel.invalidReason).toBe('exchange_failed');
    });

    it('never blocks the exchange when URL cleanup throws', async () => {
      const { viewModel, authApi } = buildViewModel({
        replaceUrl: () => {
          throw new Error('history unavailable');
        },
      });

      await viewModel.start();

      expect(authApi.exchangePasswordRecovery).toHaveBeenCalled();
      expect(viewModel.isReady).toBeTrue();
    });
  });

  describe('password strength', () => {
    it('reports empty, weak, fair, good and strong levels', () => {
      const { viewModel } = buildViewModel();

      expect(viewModel.passwordStrength.level).toBe('empty');

      viewModel.setField('newPassword', 'short');
      expect(viewModel.passwordStrength.level).toBe('weak');

      viewModel.setField('newPassword', 'lowercase');
      expect(viewModel.passwordStrength.level).toBe('fair');

      viewModel.setField('newPassword', 'Password1');
      expect(viewModel.passwordStrength.level).toBe('good');

      viewModel.setField('newPassword', 'Password1!');
      expect(viewModel.passwordStrength).toEqual(
        jasmine.objectContaining({ score: 4, level: 'strong' })
      );
    });
  });

  describe('form state', () => {
    it('setField stores values, clears its error and ignores unknown fields', () => {
      const { viewModel } = buildViewModel();
      viewModel.fieldErrors = { newPassword: 'old' };

      viewModel.setField('newPassword', 'Password1!');
      viewModel.setField('confirmPassword', 'Password1!');
      viewModel.setField('unknown', 'ignored');

      expect(viewModel.form.newPassword).toBe('Password1!');
      expect(viewModel.form.confirmPassword).toBe('Password1!');
      expect(viewModel.form.unknown).toBeUndefined();
      expect(viewModel.fieldErrors.newPassword).toBeUndefined();
    });

    it('treats non-string input as empty', () => {
      const { viewModel } = buildViewModel();
      viewModel.setField('newPassword', null);
      expect(viewModel.form.newPassword).toBe('');
    });

    it('clears a stale submit error when the user types', () => {
      const { viewModel } = buildViewModel();
      viewModel.errorMessage = 'old error';

      viewModel.setField('newPassword', 'a');

      expect(viewModel.errorMessage).toBe('');
    });

    it('cannot submit before the link is exchanged', async () => {
      const { viewModel, authApi } = buildViewModel();

      expect(await viewModel.submit()).toBeFalse();
      expect(authApi.resetPassword).not.toHaveBeenCalled();
    });
  });

  describe('submit', () => {
    async function readyViewModel() {
      const built = buildViewModel();
      await built.viewModel.start();
      return built;
    }

    it('requires both fields', async () => {
      const { viewModel, authApi } = await readyViewModel();

      expect(await viewModel.submit()).toBeFalse();

      expect(viewModel.fieldErrors.newPassword).toBe('Ingresa tu nueva contraseña.');
      expect(viewModel.fieldErrors.confirmPassword).toBe('Confirma tu nueva contraseña.');
      expect(authApi.resetPassword).not.toHaveBeenCalled();
    });

    it('enforces the domain password policy', async () => {
      const { viewModel, authApi } = await readyViewModel();
      viewModel.setField('newPassword', 'weakpass');
      viewModel.setField('confirmPassword', 'weakpass');

      expect(await viewModel.submit()).toBeFalse();

      expect(viewModel.fieldErrors.newPassword).toBe(RESET_PASSWORD_REQUIREMENTS_MESSAGE);
      expect(authApi.resetPassword).not.toHaveBeenCalled();
    });

    it('rejects a mismatched confirmation', async () => {
      const { viewModel, authApi } = await readyViewModel();
      viewModel.setField('newPassword', 'NewStrongPassword456!');
      viewModel.setField('confirmPassword', 'DifferentPassword456!');

      expect(await viewModel.submit()).toBeFalse();

      expect(viewModel.fieldErrors.confirmPassword).toBe('Las contraseñas no coinciden.');
      expect(authApi.resetPassword).not.toHaveBeenCalled();
    });

    it('submits the password, clears it from memory and reports success', async () => {
      const { viewModel, authApi } = await readyViewModel();
      viewModel.setField('newPassword', 'NewStrongPassword456!');
      viewModel.setField('confirmPassword', 'NewStrongPassword456!');

      expect(await viewModel.submit()).toBeTrue();

      expect(authApi.resetPassword).toHaveBeenCalledWith({
        new_password: 'NewStrongPassword456!',
        confirm_password: 'NewStrongPassword456!',
      });
      expect(viewModel.isSuccess).toBeTrue();
      expect(viewModel.isSubmitting).toBeFalse();
      expect(viewModel.form).toEqual({ newPassword: '', confirmPassword: '' });
      expect(viewModel.fieldErrors).toEqual({});
    });

    it('maps 401 to the expired recovery session message', async () => {
      const { viewModel, authApi } = await readyViewModel();
      authApi.resetPassword.and.rejectWith(Object.assign(new Error('nope'), { status: 401 }));
      viewModel.setField('newPassword', 'NewStrongPassword456!');
      viewModel.setField('confirmPassword', 'NewStrongPassword456!');

      expect(await viewModel.submit()).toBeFalse();

      expect(viewModel.errorMessage).toBe(RESET_PASSWORD_SESSION_EXPIRED_MESSAGE);
      expect(viewModel.isSuccess).toBeFalse();
      expect(viewModel.isSubmitting).toBeFalse();
    });

    it('maps 429 and unknown failures to user-facing copy', async () => {
      const { viewModel, authApi } = await readyViewModel();
      viewModel.setField('newPassword', 'NewStrongPassword456!');
      viewModel.setField('confirmPassword', 'NewStrongPassword456!');

      authApi.resetPassword.and.rejectWith(Object.assign(new Error('slow down'), { status: 429 }));
      await viewModel.submit();
      expect(viewModel.errorMessage).toContain('Demasiadas solicitudes');

      authApi.resetPassword.and.rejectWith(new Error('offline'));
      await viewModel.submit();
      expect(viewModel.errorMessage).toContain('No pudimos actualizar');
    });

    it('ignores concurrent submissions', async () => {
      const { viewModel, authApi } = await readyViewModel();
      let resolveReset;
      authApi.resetPassword.and.returnValue(
        new Promise((resolve) => {
          resolveReset = resolve;
        })
      );
      viewModel.setField('newPassword', 'NewStrongPassword456!');
      viewModel.setField('confirmPassword', 'NewStrongPassword456!');

      const first = viewModel.submit();
      expect(await viewModel.submit()).toBeFalse();

      resolveReset({});
      expect(await first).toBeTrue();
      expect(authApi.resetPassword).toHaveBeenCalledTimes(1);
    });
  });

  describe('navigation', () => {
    it('goToLogin and requestNewLink delegate to onNavigate', () => {
      const { viewModel, onNavigate } = buildViewModel();

      viewModel.goToLogin();
      viewModel.requestNewLink();

      expect(onNavigate).toHaveBeenCalledWith('/login');
      expect(onNavigate).toHaveBeenCalledWith('/forgot-password');
    });

    it('navigation helpers are no-ops without a callback', () => {
      const viewModel = new ResetPasswordViewModel({ authApi: {} });

      expect(() => viewModel.goToLogin()).not.toThrow();
      expect(() => viewModel.requestNewLink()).not.toThrow();
    });

    it('notifies subscribers and supports unsubscription', async () => {
      const { viewModel } = buildViewModel();
      const listener = jasmine.createSpy('listener');
      const unsubscribe = viewModel.subscribe(listener);

      viewModel.setField('newPassword', 'x');
      expect(listener).toHaveBeenCalledWith(viewModel);

      unsubscribe();
      viewModel.setField('newPassword', 'y');
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('exposes the invalid-link copy for the view', () => {
      expect(RESET_PASSWORD_INVALID_LINK_MESSAGE).toContain('no es válido');
      expect(RESET_PASSWORD_INVALID_LINK_MESSAGE).toContain('expiró');
    });

    it('start settles asynchronously without leaking state changes', async () => {
      const { viewModel } = buildViewModel();
      await viewModel.start();
      await tick();
      expect(viewModel.status).toBe('ready');
    });
  });
});
