import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import {
  ALL_PERMISSIONS,
  ADMIN_ONLY_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  Permission,
} from '../constants/permissions';
import { AdminUser } from '../models/AdminUser';
import { UnauthorizedError } from '../utils/errors';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'admin' | 'staff';
  permissions: Permission[];
  preferredLanguage: 'ta' | 'en';
  updatedAt?: Date | string;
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

async function resolveDefaultShopUser(requestedRole: 'admin' | 'staff'): Promise<AuthenticatedUser> {
  if (requestedRole === 'staff') {
    const staff = await AdminUser.findOne({ role: 'staff', isActive: true })
      .sort({ createdAt: 1 })
      .lean();

    if (staff) {
      const staffPerms = (
        (staff.permissions?.length ? staff.permissions : DEFAULT_STAFF_PERMISSIONS) as Permission[]
      ).filter((p) => !ADMIN_ONLY_PERMISSIONS.includes(p));

      return {
        id: staff._id.toString(),
        name: staff.name,
        email: staff.email,
        phone: staff.phone || '',
        role: 'staff',
        permissions: staffPerms,
        preferredLanguage: staff.preferredLanguage || 'ta',
        updatedAt: staff.updatedAt,
      };
    }

    return {
      id: '000000000000000000000002',
      name: 'Shop Staff',
      email: 'staff@shop.local',
      phone: '',
      role: 'staff',
      permissions: DEFAULT_STAFF_PERMISSIONS,
      preferredLanguage: 'ta',
    };
  }

  const admin =
    (await AdminUser.findOne({ role: 'admin', isActive: true }).sort({ createdAt: 1 }).lean()) ||
    (await AdminUser.findOne({ isActive: true }).sort({ createdAt: 1 }).lean());

  if (admin) {
    return {
      id: admin._id.toString(),
      name: admin.name,
      email: admin.email,
      phone: admin.phone || '',
      role: 'admin',
      permissions: ALL_PERMISSIONS,
      preferredLanguage: admin.preferredLanguage || 'ta',
      updatedAt: admin.updatedAt,
    };
  }

  return {
    id: '000000000000000000000001',
    name: 'Shop Administrator',
    email: 'admin@shop.local',
    phone: '',
    role: 'admin',
    permissions: ALL_PERMISSIONS,
    preferredLanguage: 'ta',
  };
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const rawHeaderRole = String(req.headers['x-active-role'] || '').toLowerCase();
    const hasHeaderRole = rawHeaderRole === 'admin' || rawHeaderRole === 'staff';
    const requestedRole: 'admin' | 'staff' = rawHeaderRole === 'staff' ? 'staff' : 'admin';

    const token = extractToken(req);
    if (!token) {
      // Login is disabled: allow direct access using the selected role (Admin or Staff)
      req.user = await resolveDefaultShopUser(requestedRole);
      next();
      return;
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    } catch {
      req.user = await resolveDefaultShopUser(requestedRole);
      next();
      return;
    }

    if (hasHeaderRole && decoded.role !== requestedRole) {
      req.user = await resolveDefaultShopUser(requestedRole);
      next();
      return;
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
      phone: user.phone || '',
      role: user.role,
      permissions: effectivePermissions,
      preferredLanguage: user.preferredLanguage || 'ta',
      updatedAt: user.updatedAt,
    };

    next();
  } catch (err) {
    next(err);
  }
}
