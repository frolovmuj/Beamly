import { AuthPage } from '@pages/auth';

import type { Route } from './+types/Auth';

export const meta: Route.MetaFunction = () => [{ title: 'Beamly | Auth' }];

export default function Auth() {
  return <AuthPage />;
}
