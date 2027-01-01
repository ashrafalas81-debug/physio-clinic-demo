import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { InactiveAccountScreen } from './InactiveAccountScreen';
import { LoadingScreen } from './LoadingScreen';

export function ProtectedRoute() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingScreen />;
  }

  if (!user || !profile) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!profile.is_active) {
    return <InactiveAccountScreen />;
  }

  return <Outlet />;
}
