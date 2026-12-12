import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ALL_PERMISSIONS, ADMIN_ONLY_PERMISSIONS, Permission } from '../constants/permissions';
import { AdminUser } from '../models/AdminUser';
import { UnauthorizedError } from '../utils/errors';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'staff';
  permissions: Permission[];
  preferredLanguage: 'ta' | 'en';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const AUTH_COOKIE_NAME = 'epc_auth_token';

interface JwtPayload {
  sub: string;
  role: 'admin' | 'staff';
}

export function signAuthToken(userId: string, role: 'admin' | 'staff'): string {
  return jwt.sign({ sub: userId, role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return null;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new UnauthorizedError('Authentication required. Please log in.');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    } catch {
      throw new UnauthorizedError('Session expired or invalid token. Please log in again.');
    }

    const user = await AdminUser.findById(decoded.sub).lean();
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User account is inactive or no longer exists.');
    }

    // Enforce backend permission boundaries: admin has all permissions; staff never gets admin-only permissions
    const effectivePermissions: Permission[] =
      user.role === 'admin'
        ? ALL_PERMISSIONS
        : (user.permissions as Permission[]).filter((p) => !ADMIN_ONLY_PERMISSIONS.includes(p));

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: effectivePermissions,
      preferredLanguage: user.preferredLanguage || 'ta',
    };

    next();
  } catch (err) {
    next(err);
  }
}
