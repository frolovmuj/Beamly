export { authStore } from '@shared/api';
export { AuthLoader } from './ui/AuthLoader';
export {
  authQueryKey,
  useAuthQuery,
  useLoginMutation,
  useLogoutMutation,
  useRegisterMutation,
} from './model/auth-queries';
export {
  githubAuthorizeUrl,
  githubErrorMessage,
  telegramAuthorizeUrl,
  telegramErrorMessage,
} from './api/auth';
