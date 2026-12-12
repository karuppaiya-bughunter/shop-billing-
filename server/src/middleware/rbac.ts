import { NextFunction, Request, Response } from 'express';
import { Permission } from '../constants/permissions';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export function hasPermission(user: Express.Request['user'], permission: Permission): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return user.permissions.includes(permission);
}

export function requireRole(...roles: Array<'admin' | 'staff'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new ForbiddenError('Administrator access is required for this action'));
    }
    next();
  };
}

export function requirePermission(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (req.user.role === 'admin') {
      return next();
    }
    const allowed = permissions.every((perm) => req.user!.permissions.includes(perm));
    if (!allowed) {
      return next(new ForbiddenError('Insufficient permissions for this operation'));
    }
    next();
  };
}

export function requireAnyPermission(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (req.user.role === 'admin') {
      return next();
    }
    const allowed = permissions.some((perm) => req.user!.permissions.includes(perm));
    if (!allowed) {
      return next(new ForbiddenError('Insufficient permissions for this operation'));
    }
    next();
  };
}
