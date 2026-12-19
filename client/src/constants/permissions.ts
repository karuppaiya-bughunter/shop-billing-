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

export const ALL_APP_PERMISSIONS: Permission[] = Object.values(PERMISSIONS);

export const DEFAULT_STAFF_PERMISSIONS: Permission[] = [
  PERMISSIONS.CATALOGUE_VIEW,
  PERMISSIONS.PRODUCT_CREATE,
  PERMISSIONS.PRODUCT_EDIT,
  PERMISSIONS.PRICE_VIEW_ELECTRICIAN,
  PERMISSIONS.PRICE_VIEW_CUSTOMER,
  PERMISSIONS.PRICE_HISTORY_VIEW,
  PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN,
  PERMISSIONS.PDF_DOWNLOAD_CUSTOMER,
  PERMISSIONS.EXCEL_EXPORT,
];

export const STAFF_ASSIGNABLE_PERMISSIONS: Array<{
  key: Permission;
  labelTa: string;
  labelEn: string;
}> = [
  { key: PERMISSIONS.CATALOGUE_VIEW, labelTa: 'பொருட்கள் பட்டியல் பார்க்க', labelEn: 'View Catalogue' },
  { key: PERMISSIONS.PRODUCT_CREATE, labelTa: 'புதிய பொருள் சேர்க்க', labelEn: 'Add Products' },
  { key: PERMISSIONS.PRODUCT_EDIT, labelTa: 'பொருள் விவரம் திருத்த', labelEn: 'Edit Products' },
  { key: PERMISSIONS.PRICE_VIEW_ELECTRICIAN, labelTa: 'எலக்ட்ரீசியன் விலை பார்க்க', labelEn: 'View Electrician Price' },
  { key: PERMISSIONS.PRICE_VIEW_CUSTOMER, labelTa: 'வாடிக்கையாளர் விலை பார்க்க', labelEn: 'View Customer Price' },
  { key: PERMISSIONS.PRICE_EDIT_ELECTRICIAN, labelTa: 'எலக்ட்ரீசியன் விலை மாற்ற', labelEn: 'Edit Electrician Price' },
  { key: PERMISSIONS.PRICE_EDIT_CUSTOMER, labelTa: 'வாடிக்கையாளர் விலை மாற்ற', labelEn: 'Edit Customer Price' },
  { key: PERMISSIONS.PRICE_HISTORY_VIEW, labelTa: 'விலை வரலாறு பார்க்க', labelEn: 'View Price History' },
  { key: PERMISSIONS.STOCK_ADJUST, labelTa: 'இருப்பு (Stock) மாற்ற', labelEn: 'Adjust Stock' },
  { key: PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN, labelTa: 'எலக்ட்ரீசியன் PDF பதிவிறக்கம்', labelEn: 'Download Electrician PDF' },
  { key: PERMISSIONS.PDF_DOWNLOAD_CUSTOMER, labelTa: 'வாடிக்கையாளர் PDF பதிவிறக்கம்', labelEn: 'Download Customer PDF' },
  { key: PERMISSIONS.EXCEL_EXPORT, labelTa: 'Excel ஏற்றுமதி', labelEn: 'Export Excel' },
  { key: PERMISSIONS.EXCEL_IMPORT, labelTa: 'Excel இறக்குமதி', labelEn: 'Import Excel' },
];
