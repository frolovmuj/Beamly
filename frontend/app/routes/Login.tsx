import { Navigate, useLocation } from 'react-router';

export default function Login() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/auth', search, hash }} replace />;
}
