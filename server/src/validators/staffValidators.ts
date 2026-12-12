import { z } from 'zod';
import { ADMIN_ONLY_PERMISSIONS, ALL_PERMISSIONS, Permission } from '../constants/permissions';

const staffAllowedPermissionEnum = z.enum(
  ALL_PERMISSIONS.filter((p) => !ADMIN_ONLY_PERMISSIONS.includes(p)) as [Permission, ...Permission[]]
);

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  phone: z.string().trim().max(30).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  permissions: z.array(staffAllowedPermissionEnum).optional(),
  preferredLanguage: z.enum(['ta', 'en']).optional().default('ta'),
  isActive: z.boolean().optional().default(true),
});

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  permissions: z.array(staffAllowedPermissionEnum).optional(),
  preferredLanguage: z.enum(['ta', 'en']).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});
