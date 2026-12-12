import { z } from 'zod';

export const updateShopSettingsSchema = z.object({
  shopNameTa: z.string().trim().min(1).max(200).optional(),
  shopNameEn: z.string().trim().min(1).max(200).optional(),
  addressTa: z.string().trim().max(500).optional(),
  addressEn: z.string().trim().max(500).optional(),
  contactNumber: z.string().trim().max(60).optional(),
  email: z.string().trim().email('Invalid email').or(z.literal('')).optional(),
  currencySymbol: z.string().trim().min(1).max(10).optional(),
  defaultLanguage: z.enum(['ta', 'en']).optional(),
  theme: z.enum(['light', 'slate']).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(10000).optional(),
  allowNegativeStock: z.boolean().optional(),
  pdfHeaderTa: z.string().trim().max(200).optional(),
  pdfHeaderEn: z.string().trim().max(200).optional(),
});
