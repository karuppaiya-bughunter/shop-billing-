import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Permission } from '../../constants/permissions';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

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
  const { user, isLoading, hasPermission } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-700">
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-4 shadow-sm">
          {t('loading')}
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to="/dashboard" replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/dashboard" replace />;
  }

  if (
    requiredAnyPermissions &&
    requiredAnyPermissions.length > 0 &&
    !requiredAnyPermissions.some((p) => hasPermission(p))
  ) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
