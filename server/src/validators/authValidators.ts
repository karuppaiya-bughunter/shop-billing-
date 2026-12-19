import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updatePreferencesSchema = z.object({
  preferredLanguage: z.enum(['ta', 'en']),
  name: z.string().trim().min(2, 'Display name must be at least 2 characters').max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email('Valid email address is required').toLowerCase().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});
