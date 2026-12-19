import bcrypt from 'bcrypt';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import {
  ALL_PERMISSIONS,
  ADMIN_ONLY_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  Permission,
} from '../constants/permissions';
import { AUTH_COOKIE_NAME, signAuthToken } from '../middleware/auth';
import { AdminUser } from '../models/AdminUser';
import { ShopSetting } from '../models/ShopSetting';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../utils/errors';

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const user = await AdminUser.findOne({ email: email.toLowerCase() }).select('+passwordHash');

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid credentials or inactive account');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid credentials or inactive account');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signAuthToken(user._id.toString(), user.role);
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());

    const effectivePermissions: Permission[] =
      user.role === 'admin'
        ? ALL_PERMISSIONS
        : (user.permissions as Permission[]).filter((p) => !ADMIN_ONLY_PERMISSIONS.includes(p));

    res.json({
      success: true,
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        role: user.role,
        permissions: effectivePermissions,
        preferredLanguage: user.preferredLanguage,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(_req: Request, res: Response): Promise<void> {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.json({ success: true, message: 'Logged out successfully' });
}

export async function getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const shopSettings = await ShopSetting.findOne({ key: 'default' }).lean();
    res.json({
      success: true,
      user: req.user,
      shopSettings: shopSettings || null,
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferences(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { preferredLanguage, name, phone, email } = req.body as {
      preferredLanguage: 'ta' | 'en';
      name?: string;
      phone?: string;
      email?: string;
    };

    let user = await AdminUser.findById(req.user!.id);
    if (!user) {
      user = await AdminUser.findOne({ role: req.user!.role, isActive: true }).sort({
        createdAt: 1,
      });
    }

    if (!user) {
      const defaultEmail =
        email || (req.user!.role === 'staff' ? 'staff@shop.local' : 'admin@shop.local');
      const existingByEmail = await AdminUser.findOne({ email: defaultEmail.toLowerCase() });
      if (existingByEmail) {
        user = existingByEmail;
      } else {
        const placeholderHash = await bcrypt.hash(`shop-${req.user!.role}-${Date.now()}`, 10);
        user = await AdminUser.create({
          name:
            name || (req.user!.role === 'staff' ? 'Shop Staff' : 'Shop Administrator'),
          email: defaultEmail.toLowerCase(),
          phone: phone || '',
          passwordHash: placeholderHash,
          role: req.user!.role,
          permissions:
            req.user!.role === 'admin' ? ALL_PERMISSIONS : DEFAULT_STAFF_PERMISSIONS,
          preferredLanguage,
          isActive: true,
        });
      }
    }

    if (email && email.toLowerCase() !== user.email) {
      const conflict = await AdminUser.findOne({
        email: email.toLowerCase(),
        _id: { $ne: user._id },
      }).lean();
      if (conflict) {
        throw new ConflictError('Email is already in use by another account');
      }
      user.email = email.toLowerCase();
    }

    user.preferredLanguage = preferredLanguage;
    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;
    await user.save();

    const effectivePermissions: Permission[] =
      user.role === 'admin'
        ? ALL_PERMISSIONS
        : (user.permissions as Permission[]).filter((p) => !ADMIN_ONLY_PERMISSIONS.includes(p));

    res.json({
      success: true,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        role: user.role,
        permissions: effectivePermissions,
        preferredLanguage: user.preferredLanguage,
        updatedAt: user.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

function serializeRoleProfile(user: {
  _id: { toString(): string };
  name: string;
  email: string;
  phone?: string;
  role: 'admin' | 'staff';
  permissions: string[];
  preferredLanguage?: 'ta' | 'en';
  updatedAt?: Date;
}) {
  const effectivePermissions: Permission[] =
    user.role === 'admin'
      ? ALL_PERMISSIONS
      : (user.permissions as Permission[]).filter((p) => !ADMIN_ONLY_PERMISSIONS.includes(p));

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    permissions: effectivePermissions,
    preferredLanguage: user.preferredLanguage || 'ta',
    updatedAt: user.updatedAt,
  };
}

async function ensureRoleProfileDoc(
  targetRole: 'admin' | 'staff',
  preferredUserId?: string
) {
  let user = preferredUserId ? await AdminUser.findById(preferredUserId) : null;
  if (!user || user.role !== targetRole) {
    user = await AdminUser.findOne({ role: targetRole, isActive: true }).sort({ createdAt: 1 });
  }
  if (!user) {
    const defaultEmail = targetRole === 'staff' ? 'staff@shop.local' : 'admin@shop.local';
    const existingByEmail = await AdminUser.findOne({ email: defaultEmail });
    if (existingByEmail) {
      user = existingByEmail;
    } else {
      const placeholderHash = await bcrypt.hash(`shop-${targetRole}-${Date.now()}`, 10);
      user = await AdminUser.create({
        name: targetRole === 'staff' ? 'Shop Staff' : 'Shop Administrator',
        email: defaultEmail,
        phone: '',
        passwordHash: placeholderHash,
        role: targetRole,
        permissions: targetRole === 'admin' ? ALL_PERMISSIONS : DEFAULT_STAFF_PERMISSIONS,
        preferredLanguage: 'ta',
        isActive: true,
      });
    }
  }
  return user;
}

export async function getProfiles(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const staffDoc = await ensureRoleProfileDoc(
      'staff',
      req.user!.role === 'staff' ? req.user!.id : undefined
    );

    if (req.user!.role !== 'admin') {
      res.json({
        success: true,
        adminProfile: null,
        staffProfile: serializeRoleProfile(staffDoc),
      });
      return;
    }

    const adminDoc = await ensureRoleProfileDoc('admin', req.user!.id);
    res.json({
      success: true,
      adminProfile: serializeRoleProfile(adminDoc),
      staffProfile: serializeRoleProfile(staffDoc),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateRoleProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetRole = String(req.params.role || '').toLowerCase();
    if (targetRole !== 'admin' && targetRole !== 'staff') {
      throw new ForbiddenError('Invalid profile role');
    }

    if (req.user!.role !== 'admin' && targetRole === 'admin') {
      throw new ForbiddenError('Staff cannot modify Admin profile');
    }

    const { preferredLanguage, name, phone, email } = req.body as {
      preferredLanguage: 'ta' | 'en';
      name?: string;
      phone?: string;
      email?: string;
    };

    const user = await ensureRoleProfileDoc(
      targetRole,
      req.user!.role === targetRole ? req.user!.id : undefined
    );

    if (email && email.toLowerCase() !== user.email) {
      const conflict = await AdminUser.findOne({
        email: email.toLowerCase(),
        _id: { $ne: user._id },
      }).lean();
      if (conflict) {
        throw new ConflictError('Email is already in use by another account');
      }
      user.email = email.toLowerCase();
    }

    user.preferredLanguage = preferredLanguage;
    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;
    await user.save();

    res.json({
      success: true,
      profile: serializeRoleProfile(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };

    const user = await AdminUser.findById(req.user!.id).select('+passwordHash');
    if (!user) throw new UnauthorizedError('User not found');

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}
