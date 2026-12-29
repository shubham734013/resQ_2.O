import { lazy } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/auth';
import { ROUTES, getRoleHome } from './routePaths';

const PendingApprovalPage = lazy(() =>
  import('../pages/public/PendingApprovalPage').then((m) => ({ default: m.PendingApprovalPage })),
);

export const AuthLoading = () => (
  <main className="min-h-screen bg-[#08090a] flex items-center justify-center px-6" aria-busy="true">
    <div className="text-center" role="status" aria-live="polite">
      <div className="mx-auto mb-3 h-8 w-8 rounded-full border-2 border-rose-500/30 border-t-rose-500 animate-spin" />
      <p className="text-sm font-medium text-zinc-200">Checking your sign-in…</p>
    </div>
  </main>
);

/**
 * Ensures user is authenticated before viewing protected child routes.
 * Preserves the requested destination path so they are redirected back after sign-in.
 */
export const RequireAuth = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <AuthLoading />;
  if (!isAuthenticated) {
    const loginPath = location.pathname.startsWith('/admin')
      ? ROUTES.PUBLIC.ADMIN_LOGIN
      : ROUTES.PUBLIC.LOGIN;
    return <Navigate to={loginPath} replace state={{ from: location.pathname + location.search }} />;
  }

  return <Outlet />;
};

// Backward-compatible alias
export const ProtectedRoute = RequireAuth;

/**
 * Checks that the authenticated user possesses one of the allowed roles.
 * If unauthorized, redirects to /unauthorized or their own role-specific dashboard.
 */
export const RoleRoute = ({ allowedRoles }: { allowedRoles: UserRole[] }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <AuthLoading />;
  if (!isAuthenticated || !user) {
    return <Navigate to={ROUTES.PUBLIC.LOGIN} replace state={{ from: location.pathname + location.search }} />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHome(user.role)} replace />;
  }

  return <Outlet />;
};

/**
 * Enforces account operational approval status.
 * Unapproved (PENDING, REJECTED, SUSPENDED) operational accounts are blocked
 * from accessing live hospital/provider/driver operations and presented with the Pending Approval UI.
 */
export const AccountStatusGuard = ({ allowPending = false }: { allowPending?: boolean } = {}) => {
  const { user, isLoading } = useAuth();

  if (isLoading) return <AuthLoading />;
  if (!user) return <Navigate to={ROUTES.PUBLIC.LOGIN} replace />;

  // Citizen USER accounts do not require admin license verification
  if (user.role === 'USER') {
    if (user.accountStatus === 'SUSPENDED') {
      return <PendingApprovalPage status="SUSPENDED" />;
    }
    return <Outlet />;
  }

  // Administrators always have operational access
  if (user.role === 'ADMIN') {
    return <Outlet />;
  }

  // Operational roles (HOSPITAL, AMBULANCE_PROVIDER, AMBULANCE_DRIVER)
  if (user.accountStatus === 'PENDING' && !allowPending) {
    return <PendingApprovalPage status="PENDING" />;
  }

  if (user.accountStatus === 'REJECTED') {
    return <PendingApprovalPage status="REJECTED" />;
  }

  if (user.accountStatus === 'SUSPENDED') {
    return <PendingApprovalPage status="SUSPENDED" />;
  }

  return <Outlet />;
};
