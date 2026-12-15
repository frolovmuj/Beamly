import { describe, expect, it } from 'vitest';

import { authErrorKey } from './auth-error';

describe('authErrorKey', () => {
  it.each([
    [0, 'auth.errors.network'],
    [401, 'auth.errors.invalidCredentials'],
    [429, 'auth.errors.tooManyAttempts'],
  ] as const)('maps HTTP %i in both modes', (status, key) => {
    expect(authErrorKey({ status }, 'login')).toBe(key);
    expect(authErrorKey({ status }, 'signup')).toBe(key);
  });

  it('maps HTTP 400 to accountExists only when signing up', () => {
    expect(authErrorKey({ status: 400 }, 'signup')).toBe(
      'auth.errors.accountExists',
    );
    expect(authErrorKey({ status: 400 }, 'login')).toBe(
      'auth.errors.signInFailed',
    );
  });

  it('falls back per mode', () => {
    expect(authErrorKey({ status: 500 }, 'login')).toBe(
      'auth.errors.signInFailed',
    );
    expect(authErrorKey({ status: 500 }, 'signup')).toBe(
      'auth.errors.signUpFailed',
    );
    expect(authErrorKey(new Error('boom'), 'login')).toBe(
      'auth.errors.signInFailed',
    );
    expect(authErrorKey(null, 'signup')).toBe('auth.errors.signUpFailed');
    expect(authErrorKey({}, 'login')).toBe('auth.errors.signInFailed');
  });
});
