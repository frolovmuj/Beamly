import { API_URL, api, type AuthTokens } from '@shared/api';

export function githubAuthorizeUrl() {
  return `${API_URL}/api/auth/github`;
}

export function telegramAuthorizeUrl() {
  return `${API_URL}/api/auth/telegram`;
}

export async function login(input: { email: string; password: string }) {
  const { data } = await api.post<AuthTokens>('/api/auth/login', input);

  return data;
}

export async function register(input: {
  name: string;
  email: string;
  password: string;
}) {
  const { data } = await api.post<AuthTokens>('/api/auth/register', input);

  return data;
}

export async function logout() {
  await api.post('/api/auth/logout');
}
