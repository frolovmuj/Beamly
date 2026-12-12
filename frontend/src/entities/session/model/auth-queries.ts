import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  ApiError,
  type AuthTokens,
  authStore,
  refreshAccessToken,
} from '@shared/api';

import { login, logout, register } from '../api/auth';

export const authQueryKey = ['auth'] as const;

export function useAuthQuery() {
  return useQuery({
    queryKey: authQueryKey,
    queryFn: async () => {
      try {
        return await refreshAccessToken();
      } catch (error) {
        authStore.clear();

        if (error instanceof ApiError && error.status === 401) {
          return null;
        }

        throw error;
      }
    },
    enabled: typeof document !== 'undefined',
    retry: false,
    staleTime: Infinity,
  });
}

function useSessionMutation<T>(mutationFn: (input: T) => Promise<AuthTokens>) {
  const client = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess(auth) {
      authStore.setAuth(auth);
      client.setQueryData(authQueryKey, auth);
    },
  });
}

export function useLoginMutation() {
  return useSessionMutation(login);
}

export function useRegisterMutation() {
  return useSessionMutation(register);
}

export function useLogoutMutation() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: logout,
    onSuccess() {
      authStore.clear();
      client.setQueryData(authQueryKey, null);
    },
  });
}
