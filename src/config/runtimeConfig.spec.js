import { getRuntimeConfig } from './runtimeConfig.js';

describe('getRuntimeConfig', () => {
  afterEach(() => {
    delete window.APP_CONFIG;
  });

  it('returns the trimmed value from window.APP_CONFIG when present', () => {
    window.APP_CONFIG = {
      VITE_API_BASE_URL: '  https://api.qatu.example/v1  ',
    };

    expect(getRuntimeConfig('VITE_API_BASE_URL', '/v1')).toBe('https://api.qatu.example/v1');
  });

  it('ignores blank values in window.APP_CONFIG and falls back to default', () => {
    window.APP_CONFIG = {
      VITE_CUSTOM_RUNTIME_ONLY: '   ',
    };

    expect(getRuntimeConfig('VITE_CUSTOM_RUNTIME_ONLY', 'fallback-value')).toBe('fallback-value');
  });

  it('returns fallback when key is missing in both runtime and build env', () => {
    expect(getRuntimeConfig('VITE_NON_EXISTENT_KEY', 'default-val')).toBe('default-val');
    expect(getRuntimeConfig('VITE_NON_EXISTENT_KEY')).toBeUndefined();
  });
});
