import { AuthApi } from './AuthApi.js';

describe('AuthApi', () => {
  let api;

  beforeEach(() => {
    api = new AuthApi();
  });

  afterEach(() => {
    if (window.fetch && window.fetch.and) {
      // Clean up spy if any
    }
  });

  describe('register', () => {
    it('should send POST request to /auth/register with correct headers and payload', async () => {
      const mockResponseData = {
        data: {
          user: { id: 'u1', email: 'user@example.com', username: 'zzz' },
          profile: { id: 'u1', username: 'zzz', full_name: 'Usuario ZZZ' },
          roles: ['buyer'],
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: true,
        status: 201,
        json: async () => mockResponseData,
      });

      const payload = {
        email: 'user@example.com',
        password: 'Password123!',
        username: 'zzz',
        full_name: 'Usuario ZZZ',
      };

      const result = await api.register(payload);

      expect(window.fetch).toHaveBeenCalledWith(
        jasmine.stringMatching(/\/auth\/register(?:\?.*)?$/),
        jasmine.objectContaining({
          method: 'POST',
          headers: jasmine.objectContaining({
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify(payload),
        })
      );
      expect(result).toEqual(mockResponseData);
    });

    it('should throw an error with backend message when response is not ok', async () => {
      const errorPayload = {
        error: {
          code: 'CONFLICT',
          message: 'A resource with these attributes already exists',
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: false,
        status: 409,
        json: async () => errorPayload,
      });

      try {
        await api.register({
          email: 'user@example.com',
          password: 'Password123!',
          username: 'zzz',
        });
        fail('Expected api.register to throw an error');
      } catch (err) {
        expect(err.message).toBe('A resource with these attributes already exists');
        expect(err.status).toBe(409);
        expect(err.data).toEqual(errorPayload);
      }
    });

    it('should capture field validation message from details array if available', async () => {
      const validationErrorPayload = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input data',
          details: [{ field: 'username', message: 'Username must be at least 3 characters' }],
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: false,
        status: 400,
        json: async () => validationErrorPayload,
      });

      try {
        await api.register({
          email: 'user@example.com',
          password: 'Password123!',
          username: 'ab',
        });
        fail('Expected api.register to throw an error');
      } catch (err) {
        expect(err.message).toBe('Username must be at least 3 characters');
        expect(err.status).toBe(400);
      }
    });
  });

  describe('login', () => {
    it('should send POST request to /auth/login with credentials', async () => {
      const mockLoginResponse = {
        data: {
          user: { id: 'u2', email: 'user@example.com', username: 'zzz' },
          profile: { id: 'u2', username: 'zzz', full_name: 'Usuario ZZZ' },
          roles: ['buyer'],
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: true,
        status: 200,
        json: async () => mockLoginResponse,
      });

      const credentials = {
        email: 'user@example.com',
        password: 'Password123!',
      };

      const result = await api.login(credentials);

      expect(window.fetch).toHaveBeenCalledWith(
        jasmine.stringMatching(/\/auth\/login(?:\?.*)?$/),
        jasmine.objectContaining({
          method: 'POST',
          headers: jasmine.objectContaining({
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify(credentials),
        })
      );
      expect(result).toEqual(mockLoginResponse);
    });

    it('should throw error when credentials are invalid', async () => {
      const errorPayload = {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid email or password',
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: false,
        status: 401,
        json: async () => errorPayload,
      });

      try {
        await api.login({ email: 'user@example.com', password: 'badpassword' });
        fail('Expected api.login to throw an error');
      } catch (err) {
        expect(err.message).toBe('Invalid email or password');
        expect(err.status).toBe(401);
        expect(err.data).toEqual(errorPayload);
      }
    });
  });

  describe('me', () => {
    it('should fetch current user profile via GET /auth/me and return parsed data on 200', async () => {
      const mockMeResponse = {
        data: {
          user: { id: 'u3', email: 'me@example.com', username: 'meuser' },
          profile: { id: 'u3', username: 'meuser', full_name: 'Me User' },
          roles: ['buyer', 'seller'],
        },
        meta: {},
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: true,
        status: 200,
        json: async () => mockMeResponse,
      });

      const result = await api.me();

      expect(window.fetch).toHaveBeenCalledWith(
        jasmine.stringMatching(/\/auth\/me(?:\?.*)?$/),
        jasmine.objectContaining({
          method: 'GET',
        })
      );
      expect(result).toEqual(mockMeResponse);
    });

    it('should throw error with status and data on non-ok (e.g. 401)', async () => {
      const errorPayload = {
        error: {
          code: 'UNAUTHORIZED',
          message: 'No active session',
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: false,
        status: 401,
        json: async () => errorPayload,
      });

      try {
        await api.me();
        fail('Expected api.me to throw');
      } catch (err) {
        expect(err.message).toBe('No active session');
        expect(err.status).toBe(401);
        expect(err.data).toEqual(errorPayload);
      }
    });
  });

  describe('refresh', () => {
    it('should call POST /auth/refresh and return parsed data on 200', async () => {
      const mockRefreshResponse = {
        data: {
          user: { id: 'u4', email: 'refresh@example.com' },
          profile: { id: 'u4' },
          roles: ['buyer'],
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: true,
        status: 200,
        json: async () => mockRefreshResponse,
      });

      const result = await api.refresh();

      expect(window.fetch).toHaveBeenCalledWith(
        jasmine.stringMatching(/\/auth\/refresh(?:\?.*)?$/),
        jasmine.objectContaining({
          method: 'POST',
        })
      );
      expect(result).toEqual(mockRefreshResponse);
    });

    it('should throw error with status and data when refresh fails', async () => {
      const errorPayload = {
        error: {
          code: 'REFRESH_TOKEN_EXPIRED',
          message: 'Refresh token expired',
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: false,
        status: 401,
        json: async () => errorPayload,
      });

      try {
        await api.refresh();
        fail('Expected api.refresh to throw');
      } catch (err) {
        expect(err.message).toBe('Refresh token expired');
        expect(err.status).toBe(401);
        expect(err.data).toEqual(errorPayload);
      }
    });
  });

  describe('logout', () => {
    it('should send POST to /auth/logout and resolve on 204', async () => {
      spyOn(window, 'fetch').and.resolveTo({
        ok: true,
        status: 204,
        json: async () => ({}),
      });

      await expectAsync(api.logout()).toBeResolved();

      expect(window.fetch).toHaveBeenCalledWith(
        jasmine.stringMatching(/\/auth\/logout(?:\?.*)?$/),
        jasmine.objectContaining({
          method: 'POST',
        })
      );
    });

    it('should throw error when logout fails with non-204 non-ok response', async () => {
      const errorPayload = {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Server error logging out',
        },
      };

      spyOn(window, 'fetch').and.resolveTo({
        ok: false,
        status: 500,
        json: async () => errorPayload,
      });

      try {
        await api.logout();
        fail('Expected api.logout to throw');
      } catch (err) {
        expect(err.message).toBe('Server error logging out');
        expect(err.status).toBe(500);
        expect(err.data).toEqual(errorPayload);
      }
    });
  });
});

// Recovered coverage from backup/pre-rebase-tests
(() => {
  (() => {
    const jsonResponse = (body, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });

    describe('AuthApi additional branches (recovered 1)', () => {
      let api;
      let fetchSpy;

      beforeEach(() => {
        api = new AuthApi();
        fetchSpy = spyOn(window, 'fetch');
      });

      describe('exchangeOAuthToken (recovered 2)', () => {
        it('exchanges the Supabase tokens for the backend session', async () => {
          const body = { data: { user: { id: 'u1' } }, meta: {} };
          fetchSpy.and.resolveTo(jsonResponse(body));

          await expectAsync(api.exchangeOAuthToken('access', 'refresh')).toBeResolvedTo(body);
          expect(fetchSpy).toHaveBeenCalledWith(
            jasmine.stringMatching(/\/auth\/oauth\/exchange(?:\?.*)?$/),
            jasmine.objectContaining({
              method: 'POST',
              body: JSON.stringify({ access_token: 'access', refresh_token: 'refresh' }),
            })
          );
        });

        it('surfaces the backend message, status and data on error', async () => {
          fetchSpy.and.resolveTo(jsonResponse({ error: { message: 'Token inválido' } }, 401));

          let error;
          try {
            await api.exchangeOAuthToken('a', 'b');
          } catch (caught) {
            error = caught;
          }
          expect(error.message).toBe('Token inválido');
          expect(error.status).toBe(401);
          expect(error.data).toEqual({ error: { message: 'Token inválido' } });
        });

        it('falls back to data.message and then to the default message', async () => {
          fetchSpy.and.resolveTo(jsonResponse({ message: 'No autorizado' }, 400));
          await expectAsync(api.exchangeOAuthToken('a', 'b')).toBeRejectedWithError(
            'No autorizado'
          );

          fetchSpy.and.resolveTo(new Response('not-json', { status: 400 }));
          await expectAsync(api.exchangeOAuthToken('a', 'b')).toBeRejectedWithError(
            'Error en el handoff de OAuth'
          );
        });
      });

      it('uses top-level message and defaults in register/login/me/refresh errors', async () => {
        fetchSpy.and.resolveTo(jsonResponse({ message: 'Registro bloqueado' }, 400));
        await expectAsync(
          api.register({ email: 'a@b.com', password: 'x', username: 'u' })
        ).toBeRejectedWithError('Registro bloqueado');

        fetchSpy.and.resolveTo(new Response('not-json', { status: 400 }));
        await expectAsync(
          api.register({ email: 'a@b.com', password: 'x', username: 'u' })
        ).toBeRejectedWithError('Error en el registro');

        fetchSpy.and.resolveTo(jsonResponse({ message: 'Bloqueado' }, 401));
        await expectAsync(api.login({ email: 'a@b.com', password: 'x' })).toBeRejectedWithError(
          'Bloqueado'
        );

        fetchSpy.and.resolveTo(new Response('', { status: 401 }));
        await expectAsync(api.login({ email: 'a@b.com', password: 'x' })).toBeRejectedWithError(
          'Credenciales inválidas'
        );

        fetchSpy.and.resolveTo(new Response('', { status: 401 }));
        await expectAsync(api.me()).toBeRejectedWithError('No se pudo cargar el usuario');

        fetchSpy.and.resolveTo(jsonResponse({ message: 'Refresh bloqueado' }, 401));
        await expectAsync(api.refresh()).toBeRejectedWithError('Refresh bloqueado');

        fetchSpy.and.resolveTo(new Response('', { status: 401 }));
        await expectAsync(api.refresh()).toBeRejectedWithError('No se pudo refrescar la sesión');
      });

      it('falls through details when the array is empty', async () => {
        fetchSpy.and.resolveTo(
          jsonResponse({ error: { details: [], message: 'Datos inválidos' } }, 400)
        );

        await expectAsync(
          api.register({ email: 'a@b.com', password: 'x', username: 'u' })
        ).toBeRejectedWithError('Datos inválidos');
      });

      it('omits full_name from the register body when it is not provided', async () => {
        fetchSpy.and.resolveTo(jsonResponse({ data: {} }));

        await api.register({ email: 'a@b.com', password: 'secret', username: 'user' });

        expect(fetchSpy.calls.first().args[1].body).toBe(
          '{"email":"a@b.com","password":"secret","username":"user"}'
        );
      });

      it('accepts a non-204 ok response and an ok:false 204 response on logout', async () => {
        fetchSpy.and.resolveTo(new Response('{}', { status: 200 }));
        await expectAsync(api.logout()).toBeResolved();

        fetchSpy.and.resolveTo(new Response(null, { status: 204 }));
        await expectAsync(api.logout()).toBeResolved();
      });

      it('maps logout failures using the top-level message and the default', async () => {
        fetchSpy.and.resolveTo(jsonResponse({ message: 'No se pudo salir' }, 500));
        await expectAsync(api.logout()).toBeRejectedWithError('No se pudo salir');

        fetchSpy.and.resolveTo(new Response('', { status: 500 }));
        await expectAsync(api.logout()).toBeRejectedWithError('No se pudo cerrar sesión');
      });
    });
  })();
})();

describe('AuthApi password recovery', () => {
  let api;
  let fetchSpy;
  const jsonResponse = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  beforeEach(() => {
    api = new AuthApi();
    fetchSpy = spyOn(window, 'fetch');
  });

  it('posts the email to /auth/forgot-password and returns the generic body', async () => {
    fetchSpy.and.resolveTo(
      jsonResponse({
        data: { message: 'Si el correo está registrado, recibirás un enlace.' },
        meta: { timestamp: '2026-12-15T00:00:00.000Z' },
      })
    );

    const result = await api.requestPasswordRecovery('buyer@example.com');

    expect(fetchSpy.calls.first().args[0]).toMatch(/\/auth\/forgot-password$/);
    expect(fetchSpy.calls.first().args[1]).toEqual(
      jasmine.objectContaining({ method: 'POST', body: '{"email":"buyer@example.com"}' })
    );
    expect(result.data.message).toContain('enlace');
  });

  it('maps a 429 on forgot-password to an error with status and code', async () => {
    fetchSpy.and.resolveTo(
      jsonResponse({ error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests' } }, 429)
    );

    try {
      await api.requestPasswordRecovery('buyer@example.com');
      fail('expected requestPasswordRecovery to throw');
    } catch (error) {
      expect(error.message).toBe('Too many requests');
      expect(error.status).toBe(429);
      expect(error.code).toBe('TOO_MANY_REQUESTS');
    }
  });

  it('exchanges the recovery credential with type=recovery by default', async () => {
    fetchSpy.and.resolveTo(jsonResponse({ data: { recovery: true } }));

    const result = await api.exchangePasswordRecovery({ token_hash: 'unit-test-token' });

    expect(fetchSpy.calls.first().args[0]).toMatch(/\/auth\/recovery\/exchange$/);
    expect(fetchSpy.calls.first().args[1].body).toBe(
      '{"token_hash":"unit-test-token","type":"recovery"}'
    );
    expect(result.data.recovery).toBe(true);
  });

  it('preserves the backend code for expired or replayed credentials', async () => {
    fetchSpy.and.resolveTo(
      jsonResponse(
        {
          error: {
            code: 'INVALID_OR_EXPIRED_RECOVERY_TOKEN',
            message: 'Invalid or expired recovery token',
          },
        },
        401
      )
    );

    try {
      await api.exchangePasswordRecovery({ token_hash: 'unit-test-token' });
      fail('expected exchangePasswordRecovery to throw');
    } catch (error) {
      expect(error.status).toBe(401);
      expect(error.code).toBe('INVALID_OR_EXPIRED_RECOVERY_TOKEN');
      expect(error.message).toBe('Invalid or expired recovery token');
    }
  });

  it('posts both passwords to /auth/reset-password', async () => {
    fetchSpy.and.resolveTo(jsonResponse({ data: { message: 'ok' } }));

    const result = await api.resetPassword({
      new_password: 'NewStrongPassword456!',
      confirm_password: 'NewStrongPassword456!',
    });

    expect(fetchSpy.calls.first().args[0]).toMatch(/\/auth\/reset-password$/);
    expect(fetchSpy.calls.first().args[1]).toEqual(
      jasmine.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          new_password: 'NewStrongPassword456!',
          confirm_password: 'NewStrongPassword456!',
        }),
      })
    );
    expect(result.data.message).toBe('ok');
  });

  it('falls back to a generic message when reset fails without a body', async () => {
    fetchSpy.and.resolveTo(new Response('', { status: 500 }));

    await expectAsync(
      api.resetPassword({
        new_password: 'NewStrongPassword456!',
        confirm_password: 'NewStrongPassword456!',
      })
    ).toBeRejectedWithError('No se pudo actualizar la contraseña');
  });
});
