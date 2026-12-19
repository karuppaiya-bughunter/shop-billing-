import React from 'react';
import { Navigate } from 'react-router-dom';
import { Permission } from '../../constants/permissions';
import { useAuth } from '../../context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: 'admin' | 'staff';
  requiredPermission?: Permission;
  requiredAnyPermissions?: Permission[];
}

export function ProtectedRoute({
  children,
  requiredRole,
  requiredPermission,
  requiredAnyPermissions,
}: ProtectedRouteProps) {
  const { user, hasPermission } = useAuth();
  const fallbackRoute = user?.role === 'staff' ? '/staff-price-list' : '/dashboard';

  if (requiredRole && user && user.role !== requiredRole) {
    return <Navigate to={fallbackRoute} replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to={fallbackRoute} replace />;
  }

  if (
    requiredAnyPermissions &&
    requiredAnyPermissions.length > 0 &&
    !requiredAnyPermissions.some((p) => hasPermission(p))
  ) {
    return <Navigate to={fallbackRoute} replace />;
  }

  return <>{children}</>;
}
