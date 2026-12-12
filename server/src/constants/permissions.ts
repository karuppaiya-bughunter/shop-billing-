export const PERMISSIONS = {
  CATALOGUE_VIEW: 'catalogue:view',
  PRODUCT_CREATE: 'product:create',
  PRODUCT_EDIT: 'product:edit',
  PRODUCT_DELETE: 'product:delete',
  PRICE_VIEW_ELECTRICIAN: 'price:view_electrician',
  PRICE_VIEW_CUSTOMER: 'price:view_customer',
  PRICE_EDIT_ELECTRICIAN: 'price:edit_electrician',
  PRICE_EDIT_CUSTOMER: 'price:edit_customer',
  PRICE_HISTORY_VIEW: 'price_history:view',
  STOCK_ADJUST: 'stock:adjust',
  CATEGORY_MANAGE: 'category:manage',
  BRAND_MANAGE: 'brand:manage',
  UNIT_MANAGE: 'unit:manage',
  PDF_DOWNLOAD_ELECTRICIAN: 'pdf:download_electrician',
  PDF_DOWNLOAD_CUSTOMER: 'pdf:download_customer',
  EXCEL_EXPORT: 'excel:export',
  EXCEL_IMPORT: 'excel:import',
  STAFF_MANAGE: 'staff:manage',
  SETTINGS_MANAGE: 'settings:manage',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: Permission[] = Object.values(PERMISSIONS);

export const DEFAULT_STAFF_PERMISSIONS: Permission[] = [
  PERMISSIONS.CATALOGUE_VIEW,
  PERMISSIONS.PRODUCT_CREATE,
  PERMISSIONS.PRODUCT_EDIT,
  PERMISSIONS.PRICE_VIEW_ELECTRICIAN,
  PERMISSIONS.PRICE_VIEW_CUSTOMER,
  PERMISSIONS.PRICE_HISTORY_VIEW,
  PERMISSIONS.STOCK_ADJUST,
  PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN,
  PERMISSIONS.PDF_DOWNLOAD_CUSTOMER,
  PERMISSIONS.EXCEL_EXPORT,
];

// Permissions that are strictly restricted to admin accounts and cannot be granted to staff
export const ADMIN_ONLY_PERMISSIONS: Permission[] = [
  PERMISSIONS.STAFF_MANAGE,
  PERMISSIONS.SETTINGS_MANAGE,
];
