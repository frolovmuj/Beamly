import { useAuthQuery } from '../model/auth-queries';

export function AuthLoader() {
  useAuthQuery();
  return null;
}
