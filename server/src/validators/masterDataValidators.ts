import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;
export const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ID format');

export const categorySchema = z.object({
  nameTa: z.string().trim().min(1, 'Tamil category name is required').max(120),
  nameEn: z.string().trim().max(120).optional().default(''),
  descriptionTa: z.string().trim().max(500).optional().default(''),
  descriptionEn: z.string().trim().max(500).optional().default(''),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const categoryUpdateSchema = categorySchema.partial();

export const subcategorySchema = z.object({
  categoryId: objectIdSchema,
  nameTa: z.string().trim().min(1, 'Tamil subcategory name is required').max(120),
  nameEn: z.string().trim().max(120).optional().default(''),
  descriptionTa: z.string().trim().max(500).optional().default(''),
  descriptionEn: z.string().trim().max(500).optional().default(''),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const subcategoryUpdateSchema = subcategorySchema.partial();

export const reorderSchema = z.object({
  orderedIds: z.array(objectIdSchema).min(1),
});

export const brandSchema = z.object({
  nameTa: z.string().trim().min(1, 'Brand name is required').max(120),
  nameEn: z.string().trim().max(120).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export const brandUpdateSchema = brandSchema.partial();

export const unitSchema = z.object({
  nameTa: z.string().trim().min(1, 'Tamil unit name is required').max(60),
  nameEn: z.string().trim().min(1, 'English unit name is required').max(60),
  symbol: z.string().trim().max(20).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export const unitUpdateSchema = unitSchema.partial();

export const deleteWithReassignSchema = z.object({
  reassignToId: objectIdSchema.optional(),
});
