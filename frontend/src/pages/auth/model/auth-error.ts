function statusOf(error: unknown): number | null {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;

    return typeof status === 'number' ? status : null;
  }

  return null;
}

export function authErrorKey(
  error: unknown,
  mode: 'login' | 'signup',
): string {
  const status = statusOf(error);

  if (status === 0) {
    return 'auth.errors.network';
  }

  if (status === 401) {
    return 'auth.errors.invalidCredentials';
  }

  if (status === 429) {
    return 'auth.errors.tooManyAttempts';
  }

  if (mode === 'signup' && status === 400) {
    return 'auth.errors.accountExists';
  }

  return mode === 'login'
    ? 'auth.errors.signInFailed'
    : 'auth.errors.signUpFailed';
}
