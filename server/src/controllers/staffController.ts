import bcrypt from 'bcrypt';
import { NextFunction, Request, Response } from 'express';
import {
  ADMIN_ONLY_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  Permission,
} from '../constants/permissions';
import { AdminUser } from '../models/AdminUser';
import { Role } from '../models/Role';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';

export async function listStaff(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const users = await AdminUser.find()
      .select('-passwordHash')
      .sort({ role: 1, createdAt: -1 })
      .lean();
    res.json({ success: true, items: users });
  } catch (err) {
    next(err);
  }
}

export async function createStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, email, phone, password, permissions, preferredLanguage, isActive } = req.body as {
      name: string;
      email: string;
      phone?: string;
      password: string;
      permissions?: Permission[];
      preferredLanguage?: 'ta' | 'en';
      isActive?: boolean;
    };

    const existing = await AdminUser.findOne({ email: email.toLowerCase() }).lean();
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const staffRole = await Role.findOne({ name: 'staff' }).lean();
    const safePermissions = (permissions || DEFAULT_STAFF_PERMISSIONS).filter(
      (p) => !ADMIN_ONLY_PERMISSIONS.includes(p)
    );

    const passwordHash = await bcrypt.hash(password, 12);

    const created = await AdminUser.create({
      name,
      email: email.toLowerCase(),
      phone: phone || '',
      passwordHash,
      role: 'staff',
      roleRef: staffRole?._id,
      permissions: safePermissions,
      preferredLanguage: preferredLanguage || 'ta',
      isActive: isActive ?? true,
      createdBy: req.user!.id,
    });

    res.status(201).json({
      success: true,
      item: {
        _id: created._id,
        name: created.name,
        email: created.email,
        phone: created.phone,
        role: created.role,
        permissions: created.permissions,
        preferredLanguage: created.preferredLanguage,
        isActive: created.isActive,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const target = await AdminUser.findById(id);
    if (!target) throw new NotFoundError('Account not found');

    if (target.role === 'admin' && target._id.toString() !== req.user!.id) {
      throw new ForbiddenError('Cannot modify another administrator account');
    }

    const { name, phone, permissions, preferredLanguage, isActive, newPassword } = req.body as {
      name?: string;
      phone?: string;
      permissions?: Permission[];
      preferredLanguage?: 'ta' | 'en';
      isActive?: boolean;
      newPassword?: string;
    };

    if (target.role === 'admin' && isActive === false) {
      throw new BadRequestError('Cannot deactivate an administrator account');
    }

    if (name !== undefined) target.name = name;
    if (phone !== undefined) target.phone = phone;
    if (preferredLanguage !== undefined) target.preferredLanguage = preferredLanguage;
    if (isActive !== undefined && target.role === 'staff') target.isActive = isActive;
    if (permissions !== undefined && target.role === 'staff') {
      target.permissions = permissions.filter((p) => !ADMIN_ONLY_PERMISSIONS.includes(p));
    }
    if (newPassword) {
      target.passwordHash = await bcrypt.hash(newPassword, 12);
    }

    await target.save();

    res.json({
      success: true,
      item: {
        _id: target._id,
        name: target.name,
        email: target.email,
        phone: target.phone,
        role: target.role,
        permissions: target.permissions,
        preferredLanguage: target.preferredLanguage,
        isActive: target.isActive,
        updatedAt: target.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const target = await AdminUser.findById(id);
    if (!target) throw new NotFoundError('Staff account not found');

    if (target.role === 'admin') {
      throw new ForbiddenError('Administrator accounts cannot be deleted');
    }

    await AdminUser.deleteOne({ _id: target._id });
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
}
