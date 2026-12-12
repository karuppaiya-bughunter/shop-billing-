import { z } from 'zod';
import { objectIdSchema } from './masterDataValidators';

export const moneyStringSchema = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined) return null;
    const str = String(val).trim();
    return str === '' ? null : str;
  })
  .refine(
    (val) => val === null || /^\d+(\.\d{1,4})?$/.test(val),
    'Price must be a valid non-negative decimal number'
  );

export const variationInputSchema = z.object({
  _id: objectIdSchema.optional(),
  size: z.string().trim().min(1, 'Variation size is required').max(100),
  unitId: objectIdSchema,
  sku: z.string().trim().min(1, 'Variation SKU is required').max(80),
  electricianPrice: moneyStringSchema,
  customerPrice: moneyStringSchema,
  stock: z.coerce.number().int().min(0, 'Stock cannot be negative').default(0),
  descriptionTa: z.string().trim().max(500).optional().default(''),
  descriptionEn: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
});

export const createProductSchema = z.object({
  nameTa: z.string().trim().min(1, 'Tamil product name is required').max(200),
  nameEn: z.string().trim().max(200).optional().default(''),
  descriptionTa: z.string().trim().max(2000).optional().default(''),
  descriptionEn: z.string().trim().max(2000).optional().default(''),
  sku: z.string().trim().min(1, 'Product SKU is required').max(80),
  modelNumber: z.string().trim().max(100).optional().default(''),
  categoryId: objectIdSchema,
  subcategoryId: objectIdSchema.nullable().optional(),
  brandId: objectIdSchema.nullable().optional(),
  searchAliases: z.array(z.string().trim().min(1).max(150)).optional().default([]),
  hasVariations: z.boolean().default(false),
  baseUnitId: objectIdSchema.nullable().optional(),
  baseSize: z.string().trim().max(100).optional().default(''),
  baseElectricianPrice: moneyStringSchema.optional(),
  baseCustomerPrice: moneyStringSchema.optional(),
  baseStock: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
  variations: z.array(variationInputSchema).optional().default([]),
});

export const updateProductSchema = createProductSchema.partial();

export const updatePricesSchema = z.object({
  variationId: objectIdSchema.nullable().optional(),
  electricianPrice: moneyStringSchema.optional(),
  customerPrice: moneyStringSchema.optional(),
  reason: z.string().trim().max(300).optional().default(''),
});

export const adjustStockSchema = z.object({
  variationId: objectIdSchema.nullable().optional(),
  changeType: z.enum(['add', 'reduce', 'adjustment']),
  quantity: z.coerce.number().int().min(0, 'Quantity must be 0 or greater'),
  remarks: z.string().trim().max(500).optional().default(''),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const reorderImagesSchema = z.object({
  orderedImageIds: z.array(objectIdSchema).min(1),
});
