import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, roleHome } from '../context/AuthContext.jsx';
import { PageLoader } from './ui/index.jsx';

/** Route guard: requires sign-in and (optionally) specific roles. */
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader full label="Checking your session…" />;
  if (!user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from: from !== '/login' && from !== '/' ? from : undefined }} />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to={roleHome(user)} replace />;
  return children;
}

/** Signed-in users should not linger on login/register pages. */
export function GuestOnly({ children, allow }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader full label="Checking your session…" />;
  if (user && (!allow || !allow.includes(user.role))) return <Navigate to={roleHome(user)} replace />;
  return children;
}
