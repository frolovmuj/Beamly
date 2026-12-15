import { Navigate, useLocation } from 'react-router';

import type { Route } from './+types/Login';

export const meta: Route.MetaFunction = () => [{ title: 'Beamly | Auth' }];

export default function Login() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/auth', search, hash }} replace />;
}
