import { Permission } from '../constants/permissions';

export type Language = 'ta' | 'en';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'admin' | 'staff';
  permissions: Permission[];
  preferredLanguage: Language;
  updatedAt?: string;
}

export interface StaffAccount {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: 'admin' | 'staff';
  permissions: Permission[];
  preferredLanguage: Language;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface ShopSettings {
  _id?: string;
  shopNameTa: string;
  shopNameEn: string;
  logoUrl: string;
  addressTa: string;
  addressEn: string;
  contactNumber: string;
  email: string;
  currencySymbol: string;
  defaultLanguage: Language;
  theme: 'light' | 'slate';
  lowStockThreshold: number;
  allowNegativeStock: boolean;
  pdfHeaderTa: string;
  pdfHeaderEn: string;
}

export interface Category {
  _id: string;
  nameTa: string;
  nameEn: string;
  slug: string;
  descriptionTa?: string;
  descriptionEn?: string;
  imageUrl?: string;
  sortOrder: number;
  isActive: boolean;
  productCount?: number;
  subcategoryCount?: number;
  sampleProductImages?: string[];
  sampleProducts?: Array<{
    _id: string;
    nameTa: string;
    nameEn: string;
    sku: string;
    imageUrl: string;
  }>;
}

export interface Subcategory {
  _id: string;
  categoryId: string | { _id: string; nameTa: string; nameEn: string; slug: string };
  nameTa: string;
  nameEn: string;
  slug: string;
  descriptionTa?: string;
  descriptionEn?: string;
  sortOrder: number;
  isActive: boolean;
  productCount?: number;
}

export interface Brand {
  _id: string;
  nameTa: string;
  nameEn: string;
  slug: string;
  description?: string;
  isActive: boolean;
  productCount?: number;
}

export interface Unit {
  _id: string;
  nameTa: string;
  nameEn: string;
  symbol: string;
  slug: string;
  isActive: boolean;
  usageCount?: number;
}

export interface ProductImage {
  _id: string;
  productId: string;
  url: string;
  publicId: string;
  storageProvider: 'cloudinary' | 'local';
  sortOrder: number;
  isPrimary: boolean;
  originalName?: string;
}

export interface ProductVariation {
  _id?: string;
  productId?: string;
  size: string;
  unitId: string | Unit;
  sku: string;
  electricianPrice?: string | null;
  customerPrice?: string | null;
  stock: number;
  descriptionTa?: string;
  descriptionEn?: string;
  isActive: boolean;
  sortOrder?: number;
}

export interface Product {
  _id: string;
  nameTa: string;
  nameEn: string;
  descriptionTa: string;
  descriptionEn: string;
  sku: string;
  modelNumber: string;
  categoryId: Category | string;
  subcategoryId?: Subcategory | string | null;
  brandId?: Brand | string | null;
  primaryImageUrl: string;
  searchAliases: string[];
  hasVariations: boolean;
  baseUnitId?: Unit | string | null;
  baseSize?: string;
  baseElectricianPrice?: string | null;
  baseCustomerPrice?: string | null;
  baseStock: number;
  isActive: boolean;
  variations: ProductVariation[];
  images: ProductImage[];
  totalStock?: number;
  stockState?: 'in_stock' | 'low_stock' | 'out_of_stock';
  createdAt: string;
  updatedAt: string;
}

export interface PriceListRow {
  productId: string;
  variationId: string | null;
  sku: string;
  nameTa: string;
  nameEn: string;
  categoryNameTa: string;
  categoryNameEn: string;
  subcategoryNameTa: string;
  subcategoryNameEn: string;
  brandNameTa: string;
  brandNameEn: string;
  size: string;
  unitNameTa: string;
  unitNameEn: string;
  unitSymbol: string;
  stock: number;
  electricianPrice?: string | null;
  customerPrice?: string | null;
}

export interface PriceHistoryItem {
  _id: string;
  productId: { _id: string; nameTa: string; nameEn: string; sku: string; isActive: boolean } | null;
  variationId?: { _id: string; size: string; sku: string } | null;
  sku: string;
  previousElectricianPrice?: string | null;
  newElectricianPrice?: string | null;
  previousCustomerPrice?: string | null;
  newCustomerPrice?: string | null;
  priceTypeChanged: 'electrician' | 'customer' | 'both' | 'initial';
  changedBy: { _id: string; name: string; email: string; role: string } | null;
  source: 'manual' | 'excel_import' | 'pdf_import';
  reason?: string;
  createdAt: string;
}

export interface InventoryItem {
  productId: string;
  variationId: string | null;
  sku: string;
  nameTa: string;
  nameEn: string;
  categoryNameTa: string;
  categoryNameEn: string;
  size: string;
  unitLabel: string;
  stock: number;
  stockState: 'in_stock' | 'low_stock' | 'out_of_stock';
}

export interface InventoryTransactionItem {
  _id: string;
  productId: { _id: string; nameTa: string; nameEn: string; sku: string } | null;
  variationId?: { _id: string; size: string; sku: string } | null;
  sku: string;
  changeType: 'add' | 'reduce' | 'adjustment' | 'initial';
  quantityChange: number;
  previousStock: number;
  newStock: number;
  remarks?: string;
  performedBy: { _id: string; name: string; email: string } | null;
  createdAt: string;
}

export interface DashboardData {
  stats: {
    totalProducts: number;
    totalCategories: number;
    totalSubcategories: number;
    totalVariations: number;
    totalBrands: number;
    lowStockCount: number;
    outOfStockCount: number;
    lowStockThreshold: number;
  };
  recentlyAddedProducts: Product[];
  recentlyUpdatedProducts: Product[];
  recentPriceChanges: PriceHistoryItem[];
}

export interface ExcelImportRow {
  rowNumber: number;
  productSku: string;
  variationSku: string;
  nameTa: string;
  nameEn: string;
  descriptionTa: string;
  descriptionEn: string;
  modelNumber: string;
  categoryName: string;
  subcategoryName: string;
  brandName: string;
  size: string;
  unitName: string;
  electricianPrice: string | null;
  customerPrice: string | null;
  stock: number;
  searchAliases: string[];
  errors: string[];
  isExistingSku: boolean;
  wouldChangePrice: boolean;
}

export interface ExcelPreviewResult {
  totalRows: number;
  validRowsCount: number;
  invalidRowsCount: number;
  rows: ExcelImportRow[];
  missingCategories: string[];
  missingSubcategories: Array<{ categoryName: string; subcategoryName: string }>;
  missingBrands: string[];
  missingUnits: string[];
  existingSkuMatches: string[];
}

export type PriceTargetMode = 'auto' | 'electrician' | 'customer' | 'both';
export type PriceListFileType = 'xlsx' | 'csv' | 'pdf';

export interface PriceListTargetCandidate {
  key: string;
  productId: string;
  variationId: string | null;
  sku: string;
  nameTa: string;
  nameEn: string;
  size: string;
  unitLabel: string;
  currentElectricianPrice: string | null;
  currentCustomerPrice: string | null;
}

export interface ParsedPriceListRow {
  rowNumber: number;
  rawLine: string;
  sku: string;
  nameTa: string;
  nameEn: string;
  displayName: string;
  size: string;
  unitName: string;
  categoryName: string;
  electricianPrice: string | null;
  customerPrice: string | null;
  genericPrice: string | null;
  matchType: 'sku' | 'name_exact' | 'name_fuzzy' | 'unmatched';
  matchedProductId: string | null;
  matchedVariationId: string | null;
  matchedSku: string;
  matchedLabel: string;
  currentElectricianPrice: string | null;
  currentCustomerPrice: string | null;
  action: 'update' | 'create_new' | 'skip';
  errors: string[];
}

export interface PriceListImportPreview {
  fileType: PriceListFileType;
  detectedGenericPriceColumn: boolean;
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  invalidCount: number;
  rows: ParsedPriceListRow[];
  targetCandidates: PriceListTargetCandidate[];
}
