import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { PERMISSIONS } from '../constants/permissions';
import { AuthenticatedUser } from '../middleware/auth';
import { hasPermission } from '../middleware/rbac';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { InventoryTransaction } from '../models/InventoryTransaction';
import { PriceHistory } from '../models/PriceHistory';
import { Product } from '../models/Product';
import { ProductVariation } from '../models/ProductVariation';
import { Subcategory } from '../models/Subcategory';
import { Unit } from '../models/Unit';
import { decimalsEqual, fromDecimal128, toDecimal128 } from '../utils/decimal';
import { BadRequestError, ForbiddenError } from '../utils/errors';
import { createSlug } from '../utils/slug';
import { getIsolatedPriceListService } from './productService';
import { syncProductSearchIndex } from './searchService';

export interface ExcelImportRowParsed {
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
  rows: ExcelImportRowParsed[];
  missingCategories: string[];
  missingSubcategories: Array<{ categoryName: string; subcategoryName: string }>;
  missingBrands: string[];
  missingUnits: string[];
  existingSkuMatches: string[];
}

function cellText(row: ExcelJS.Row, colIndex: number): string {
  const val = row.getCell(colIndex).value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && 'text' in val && typeof val.text === 'string') {
    return val.text.trim();
  }
  if (typeof val === 'object' && 'result' in val && val.result !== undefined) {
    return String(val.result).trim();
  }
  return String(val).trim();
}

export async function generateImportTemplateBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Products_Import');

  sheet.columns = [
    { header: 'Product SKU *', key: 'productSku', width: 18 },
    { header: 'Variation SKU (Optional)', key: 'variationSku', width: 20 },
    { header: 'Tamil Name (தமிழ் பெயர்) *', key: 'nameTa', width: 28 },
    { header: 'English Name', key: 'nameEn', width: 24 },
    { header: 'Category *', key: 'category', width: 20 },
    { header: 'Subcategory', key: 'subcategory', width: 20 },
    { header: 'Brand', key: 'brand', width: 18 },
    { header: 'Model Number', key: 'modelNumber', width: 16 },
    { header: 'Size / Variation', key: 'size', width: 16 },
    { header: 'Unit *', key: 'unit', width: 14 },
    { header: 'Electrician Price', key: 'electricianPrice', width: 18 },
    { header: 'Customer Price', key: 'customerPrice', width: 18 },
    { header: 'Stock Qty', key: 'stock', width: 12 },
    { header: 'Search Aliases (comma separated)', key: 'aliases', width: 30 },
    { header: 'Tamil Description', key: 'descriptionTa', width: 28 },
    { header: 'English Description', key: 'descriptionEn', width: 28 },
  ];

  sheet.getRow(1).font = { bold: true };

  const guide = workbook.addWorksheet('Instructions');
  guide.addRow(['Electrical & Plumbing Digital Price Catalogue - Excel Import Template']);
  guide.addRow(['1. Required columns: Product SKU, Tamil Name, Category, Unit.']);
  guide.addRow(['2. Preserve Tamil Unicode UTF-8 characters when saving as .xlsx.']);
  guide.addRow(['3. If a product has variations, repeat Product SKU with unique Variation SKU per row.']);
  guide.addRow(['4. Leave Electrician Price or Customer Price blank if unknown (do not enter 0 for unknown).']);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function previewExcelImportService(buffer: Buffer): Promise<ExcelPreviewResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new BadRequestError('Excel workbook contains no worksheets');
  }

  const [categories, subcategories, brands, units, existingProducts, existingVars] =
    await Promise.all([
      Category.find().lean(),
      Subcategory.find().lean(),
      Brand.find().lean(),
      Unit.find().lean(),
      Product.find({}, 'sku baseElectricianPrice baseCustomerPrice').lean(),
      ProductVariation.find({}, 'sku electricianPrice customerPrice').lean(),
    ]);

  const catSet = new Set(
    categories.flatMap((c) => [c.nameTa.toLowerCase(), c.nameEn.toLowerCase()].filter(Boolean))
  );
  const subByName = new Set(
    subcategories.flatMap((s) => [s.nameTa.toLowerCase(), s.nameEn.toLowerCase()].filter(Boolean))
  );
  const brandSet = new Set(
    brands.flatMap((b) => [b.nameTa.toLowerCase(), b.nameEn.toLowerCase()].filter(Boolean))
  );
  const unitSet = new Set(
    units.flatMap((u) =>
      [u.nameTa.toLowerCase(), u.nameEn.toLowerCase(), u.symbol.toLowerCase()].filter(Boolean)
    )
  );

  const existingProdSkuMap = new Map(existingProducts.map((p) => [p.sku.toUpperCase(), p]));
  const existingVarSkuMap = new Map(existingVars.map((v) => [v.sku.toUpperCase(), v]));

  const seenVariationSkus = new Set<string>();
  const seenSingleProductSkus = new Set<string>();

  const missingCategories = new Set<string>();
  const missingSubcategoriesMap = new Map<string, { categoryName: string; subcategoryName: string }>();
  const missingBrands = new Set<string>();
  const missingUnits = new Set<string>();
  const existingSkuMatches = new Set<string>();

  const rows: ExcelImportRowParsed[] = [];

  for (let rowNum = 2; rowNum <= sheet.rowCount; rowNum++) {
    const row = sheet.getRow(rowNum);
    const productSku = cellText(row, 1).toUpperCase();
    const variationSku = cellText(row, 2).toUpperCase();
    const nameTa = cellText(row, 3);
    const nameEn = cellText(row, 4);
    const categoryName = cellText(row, 5);
    const subcategoryName = cellText(row, 6);
    const brandName = cellText(row, 7);
    const modelNumber = cellText(row, 8);
    const size = cellText(row, 9);
    const unitName = cellText(row, 10);
    const elecRaw = cellText(row, 11);
    const custRaw = cellText(row, 12);
    const stockRaw = cellText(row, 13);
    const aliasesRaw = cellText(row, 14);
    const descriptionTa = cellText(row, 15);
    const descriptionEn = cellText(row, 16);

    // Skip completely empty rows
    if (!productSku && !nameTa && !categoryName) continue;

    const errors: string[] = [];
    if (!productSku) errors.push('Product SKU is required');
    if (!nameTa) errors.push('Tamil Name is required');
    if (!categoryName) errors.push('Category is required');
    if (!unitName) errors.push('Unit is required');

    if (variationSku) {
      if (seenVariationSkus.has(variationSku)) {
        errors.push(`Duplicate Variation SKU "${variationSku}" in spreadsheet`);
      }
      seenVariationSkus.add(variationSku);
    } else if (productSku) {
      if (seenSingleProductSkus.has(productSku)) {
        errors.push(`Duplicate Product SKU "${productSku}" without Variation SKU`);
      }
      seenSingleProductSkus.add(productSku);
    }

    let electricianPrice: string | null = null;
    if (elecRaw !== '') {
      if (!/^\d+(\.\d{1,4})?$/.test(elecRaw)) {
        errors.push(`Invalid Electrician Price "${elecRaw}"`);
      } else {
        electricianPrice = fromDecimal128(toDecimal128(elecRaw));
      }
    }

    let customerPrice: string | null = null;
    if (custRaw !== '') {
      if (!/^\d+(\.\d{1,4})?$/.test(custRaw)) {
        errors.push(`Invalid Customer Price "${custRaw}"`);
      } else {
        customerPrice = fromDecimal128(toDecimal128(custRaw));
      }
    }

    let stock = 0;
    if (stockRaw !== '') {
      if (!/^\d+$/.test(stockRaw)) {
        errors.push(`Invalid Stock quantity "${stockRaw}"`);
      } else {
        stock = Number.parseInt(stockRaw, 10);
      }
    }

    if (categoryName && !catSet.has(categoryName.toLowerCase())) {
      missingCategories.add(categoryName);
    }
    if (subcategoryName && !subByName.has(subcategoryName.toLowerCase())) {
      missingSubcategoriesMap.set(`${categoryName}::${subcategoryName}`, {
        categoryName,
        subcategoryName,
      });
    }
    if (brandName && !brandSet.has(brandName.toLowerCase())) {
      missingBrands.add(brandName);
    }
    if (unitName && !unitSet.has(unitName.toLowerCase())) {
      missingUnits.add(unitName);
    }

    const effectiveSku = variationSku || productSku;
    const isExistingProd = existingProdSkuMap.has(productSku);
    const isExistingVar = variationSku ? existingVarSkuMap.has(variationSku) : false;
    const isExistingSku = variationSku ? isExistingVar : isExistingProd;

    let wouldChangePrice = false;
    if (isExistingVar && variationSku) {
      const existingV = existingVarSkuMap.get(variationSku)!;
      const prevE = fromDecimal128(existingV.electricianPrice);
      const prevC = fromDecimal128(existingV.customerPrice);
      if ((electricianPrice !== null && prevE !== electricianPrice) || (customerPrice !== null && prevC !== customerPrice)) {
        wouldChangePrice = true;
      }
      existingSkuMatches.add(effectiveSku);
    } else if (!variationSku && isExistingProd) {
      const existingP = existingProdSkuMap.get(productSku)!;
      const prevE = fromDecimal128(existingP.baseElectricianPrice);
      const prevC = fromDecimal128(existingP.baseCustomerPrice);
      if ((electricianPrice !== null && prevE !== electricianPrice) || (customerPrice !== null && prevC !== customerPrice)) {
        wouldChangePrice = true;
      }
      existingSkuMatches.add(effectiveSku);
    }

    rows.push({
      rowNumber: rowNum,
      productSku,
      variationSku,
      nameTa,
      nameEn,
      descriptionTa,
      descriptionEn,
      modelNumber,
      categoryName,
      subcategoryName,
      brandName,
      size,
      unitName,
      electricianPrice,
      customerPrice,
      stock,
      searchAliases: aliasesRaw
        ? aliasesRaw
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean)
        : [],
      errors,
      isExistingSku,
      wouldChangePrice,
    });
  }

  const validRowsCount = rows.filter((r) => r.errors.length === 0).length;

  return {
    totalRows: rows.length,
    validRowsCount,
    invalidRowsCount: rows.length - validRowsCount,
    rows,
    missingCategories: Array.from(missingCategories),
    missingSubcategories: Array.from(missingSubcategoriesMap.values()),
    missingBrands: Array.from(missingBrands),
    missingUnits: Array.from(missingUnits),
    existingSkuMatches: Array.from(existingSkuMatches),
  };
}

export async function commitExcelImportService(
  payload: {
    rows: ExcelImportRowParsed[];
    createMissingMasterData: boolean;
    allowOverwriteExisting: boolean;
    allowPriceOverwrite: boolean;
    categoryMappings?: Record<string, string>;
    subcategoryMappings?: Record<string, string>;
    brandMappings?: Record<string, string>;
    unitMappings?: Record<string, string>;
  },
  user: AuthenticatedUser
) {
  const canEditElectrician = hasPermission(user, PERMISSIONS.PRICE_EDIT_ELECTRICIAN);
  const canEditCustomer = hasPermission(user, PERMISSIONS.PRICE_EDIT_CUSTOMER);

  const succeededRows: number[] = [];
  const failedRows: Array<{ rowNumber: number; sku: string; reason: string }> = [];
  const affectedProductIds = new Set<string>();

  for (const row of payload.rows) {
    try {
      if (row.errors && row.errors.length > 0) {
        throw new Error(row.errors.join('; '));
      }

      // 1. Resolve Category
      let categoryId: mongoose.Types.ObjectId | null = null;
      const mappedCatId = payload.categoryMappings?.[row.categoryName];
      if (mappedCatId) {
        categoryId = new mongoose.Types.ObjectId(mappedCatId);
      } else {
        let cat = await Category.findOne({
          $or: [
            { nameTa: new RegExp(`^${row.categoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
            { nameEn: new RegExp(`^${row.categoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          ],
        });
        if (!cat) {
          if (!payload.createMissingMasterData) {
            throw new Error(`Category "${row.categoryName}" does not exist`);
          }
          if (!hasPermission(user, PERMISSIONS.CATEGORY_MANAGE)) {
            throw new ForbiddenError('Only admin can create missing categories during import');
          }
          cat = await Category.create({
            nameTa: row.categoryName,
            nameEn: row.categoryName,
            slug: createSlug(row.categoryName),
            isActive: true,
          });
        }
        categoryId = cat._id as mongoose.Types.ObjectId;
      }

      // 2. Resolve Subcategory (optional)
      let subcategoryId: mongoose.Types.ObjectId | null = null;
      if (row.subcategoryName) {
        const mappedSubId = payload.subcategoryMappings?.[row.subcategoryName];
        if (mappedSubId) {
          subcategoryId = new mongoose.Types.ObjectId(mappedSubId);
        } else {
          let sub = await Subcategory.findOne({
            categoryId,
            $or: [
              { nameTa: new RegExp(`^${row.subcategoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
              { nameEn: new RegExp(`^${row.subcategoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
            ],
          });
          if (!sub) {
            if (!payload.createMissingMasterData) {
              throw new Error(`Subcategory "${row.subcategoryName}" does not exist`);
            }
            if (!hasPermission(user, PERMISSIONS.CATEGORY_MANAGE)) {
              throw new ForbiddenError('Only admin can create missing subcategories during import');
            }
            sub = await Subcategory.create({
              categoryId,
              nameTa: row.subcategoryName,
              nameEn: row.subcategoryName,
              slug: createSlug(row.subcategoryName),
              isActive: true,
            });
          }
          subcategoryId = sub._id as mongoose.Types.ObjectId;
        }
      }

      // 3. Resolve Brand (optional)
      let brandId: mongoose.Types.ObjectId | null = null;
      if (row.brandName) {
        const mappedBrandId = payload.brandMappings?.[row.brandName];
        if (mappedBrandId) {
          brandId = new mongoose.Types.ObjectId(mappedBrandId);
        } else {
          let brand = await Brand.findOne({
            $or: [
              { nameTa: new RegExp(`^${row.brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
              { nameEn: new RegExp(`^${row.brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
            ],
          });
          if (!brand) {
            if (!payload.createMissingMasterData) {
              throw new Error(`Brand "${row.brandName}" does not exist`);
            }
            if (!hasPermission(user, PERMISSIONS.BRAND_MANAGE)) {
              throw new ForbiddenError('Only admin can create missing brands during import');
            }
            brand = await Brand.create({
              nameTa: row.brandName,
              nameEn: row.brandName,
              slug: createSlug(row.brandName),
              isActive: true,
            });
          }
          brandId = brand._id as mongoose.Types.ObjectId;
        }
      }

      // 4. Resolve Unit
      let unitId: mongoose.Types.ObjectId | null = null;
      const mappedUnitId = payload.unitMappings?.[row.unitName];
      if (mappedUnitId) {
        unitId = new mongoose.Types.ObjectId(mappedUnitId);
      } else {
        let unit = await Unit.findOne({
          $or: [
            { nameTa: new RegExp(`^${row.unitName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
            { nameEn: new RegExp(`^${row.unitName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
            { symbol: new RegExp(`^${row.unitName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          ],
        });
        if (!unit) {
          if (!payload.createMissingMasterData) {
            throw new Error(`Unit "${row.unitName}" does not exist`);
          }
          if (!hasPermission(user, PERMISSIONS.UNIT_MANAGE)) {
            throw new ForbiddenError('Only admin can create missing units during import');
          }
          unit = await Unit.create({
            nameTa: row.unitName,
            nameEn: row.unitName,
            symbol: row.unitName.slice(0, 12),
            slug: createSlug(row.unitName),
            isActive: true,
          });
        }
        unitId = unit._id as mongoose.Types.ObjectId;
      }

      const hasVariation = Boolean(row.variationSku);
      let product = await Product.findOne({ sku: row.productSku.toUpperCase() });

      if (!product) {
        product = await Product.create({
          nameTa: row.nameTa,
          nameEn: row.nameEn || '',
          descriptionTa: row.descriptionTa || '',
          descriptionEn: row.descriptionEn || '',
          sku: row.productSku.toUpperCase(),
          modelNumber: row.modelNumber || '',
          categoryId,
          subcategoryId,
          brandId,
          searchAliases: row.searchAliases || [],
          hasVariations: hasVariation,
          baseUnitId: hasVariation ? null : unitId,
          baseSize: hasVariation ? '' : row.size || '',
          baseElectricianPrice:
            !hasVariation && canEditElectrician ? toDecimal128(row.electricianPrice) : null,
          baseCustomerPrice:
            !hasVariation && canEditCustomer ? toDecimal128(row.customerPrice) : null,
          baseStock: hasVariation ? 0 : row.stock,
          isActive: true,
          createdBy: user.id,
          updatedBy: user.id,
        });

        if (!hasVariation && (product.baseElectricianPrice !== null || product.baseCustomerPrice !== null)) {
          await PriceHistory.create({
            productId: product._id,
            variationId: null,
            sku: product.sku,
            previousElectricianPrice: null,
            newElectricianPrice: product.baseElectricianPrice,
            previousCustomerPrice: null,
            newCustomerPrice: product.baseCustomerPrice,
            priceTypeChanged: 'initial',
            changedBy: user.id,
            source: 'excel_import',
            reason: 'Excel import',
          });
        }
        if (!hasVariation && product.baseStock > 0) {
          await InventoryTransaction.create({
            productId: product._id,
            variationId: null,
            sku: product.sku,
            changeType: 'initial',
            quantityChange: product.baseStock,
            previousStock: 0,
            newStock: product.baseStock,
            remarks: 'Excel import',
            performedBy: user.id,
          });
        }
      } else if (!hasVariation) {
        if (!payload.allowOverwriteExisting) {
          throw new Error(`Product SKU "${row.productSku}" already exists and overwrite is disabled`);
        }

        const prevElec = product.baseElectricianPrice ?? null;
        const prevCust = product.baseCustomerPrice ?? null;
        const nextElec =
          row.electricianPrice !== null && payload.allowPriceOverwrite && canEditElectrician
            ? toDecimal128(row.electricianPrice)
            : prevElec;
        const nextCust =
          row.customerPrice !== null && payload.allowPriceOverwrite && canEditCustomer
            ? toDecimal128(row.customerPrice)
            : prevCust;

        product.nameTa = row.nameTa;
        if (row.nameEn) product.nameEn = row.nameEn;
        product.categoryId = categoryId;
        product.subcategoryId = subcategoryId;
        product.brandId = brandId;
        product.baseUnitId = unitId;
        product.baseSize = row.size || product.baseSize;
        product.baseElectricianPrice = nextElec;
        product.baseCustomerPrice = nextCust;
        product.updatedBy = new mongoose.Types.ObjectId(user.id);
        await product.save();

        const elecChanged = !decimalsEqual(prevElec, nextElec);
        const custChanged = !decimalsEqual(prevCust, nextCust);
        if (elecChanged || custChanged) {
          await PriceHistory.create({
            productId: product._id,
            variationId: null,
            sku: product.sku,
            previousElectricianPrice: prevElec,
            newElectricianPrice: nextElec,
            previousCustomerPrice: prevCust,
            newCustomerPrice: nextCust,
            priceTypeChanged: elecChanged && custChanged ? 'both' : elecChanged ? 'electrician' : 'customer',
            changedBy: user.id,
            source: 'excel_import',
            reason: 'Excel import update',
          });
        }
      }

      if (hasVariation) {
        if (!product.hasVariations) {
          product.hasVariations = true;
          await product.save();
        }
        const varSku = row.variationSku.toUpperCase();
        const existingVar = await ProductVariation.findOne({ sku: varSku });

        if (!existingVar) {
          const createdVar = await ProductVariation.create({
            productId: product._id,
            size: row.size || 'Standard',
            unitId,
            sku: varSku,
            electricianPrice: canEditElectrician ? toDecimal128(row.electricianPrice) : null,
            customerPrice: canEditCustomer ? toDecimal128(row.customerPrice) : null,
            stock: row.stock,
            isActive: true,
          });
          if (createdVar.electricianPrice !== null || createdVar.customerPrice !== null) {
            await PriceHistory.create({
              productId: product._id,
              variationId: createdVar._id,
              sku: createdVar.sku,
              previousElectricianPrice: null,
              newElectricianPrice: createdVar.electricianPrice,
              previousCustomerPrice: null,
              newCustomerPrice: createdVar.customerPrice,
              priceTypeChanged: 'initial',
              changedBy: user.id,
              source: 'excel_import',
              reason: 'Excel import',
            });
          }
          if (createdVar.stock > 0) {
            await InventoryTransaction.create({
              productId: product._id,
              variationId: createdVar._id,
              sku: createdVar.sku,
              changeType: 'initial',
              quantityChange: createdVar.stock,
              previousStock: 0,
              newStock: createdVar.stock,
              remarks: 'Excel import',
              performedBy: user.id,
            });
          }
        } else {
          if (!payload.allowOverwriteExisting) {
            throw new Error(`Variation SKU "${varSku}" already exists and overwrite is disabled`);
          }
          const prevElec = existingVar.electricianPrice;
          const prevCust = existingVar.customerPrice;
          const nextElec =
            row.electricianPrice !== null && payload.allowPriceOverwrite && canEditElectrician
              ? toDecimal128(row.electricianPrice)
              : prevElec;
          const nextCust =
            row.customerPrice !== null && payload.allowPriceOverwrite && canEditCustomer
              ? toDecimal128(row.customerPrice)
              : prevCust;

          existingVar.size = row.size || existingVar.size;
          existingVar.unitId = unitId;
          existingVar.electricianPrice = nextElec;
          existingVar.customerPrice = nextCust;
          await existingVar.save();

          const elecChanged = !decimalsEqual(prevElec, nextElec);
          const custChanged = !decimalsEqual(prevCust, nextCust);
          if (elecChanged || custChanged) {
            await PriceHistory.create({
              productId: product._id,
              variationId: existingVar._id,
              sku: existingVar.sku,
              previousElectricianPrice: prevElec,
              newElectricianPrice: nextElec,
              previousCustomerPrice: prevCust,
              newCustomerPrice: nextCust,
              priceTypeChanged:
                elecChanged && custChanged ? 'both' : elecChanged ? 'electrician' : 'customer',
              changedBy: user.id,
              source: 'excel_import',
              reason: 'Excel import update',
            });
          }
        }
      }

      affectedProductIds.add((product._id as mongoose.Types.ObjectId).toString());
      succeededRows.push(row.rowNumber);
    } catch (err) {
      failedRows.push({
        rowNumber: row.rowNumber,
        sku: row.variationSku || row.productSku,
        reason: err instanceof Error ? err.message : 'Import failed',
      });
    }
  }

  for (const pid of affectedProductIds) {
    await syncProductSearchIndex(new mongoose.Types.ObjectId(pid));
  }

  return {
    totalProcessed: payload.rows.length,
    succeededCount: succeededRows.length,
    failedCount: failedRows.length,
    succeededRows,
    failedRows,
  };
}

export async function exportExcelBufferService(
  mode: 'all_products' | 'electrician_prices' | 'customer_prices' | 'inventory',
  user: AuthenticatedUser
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Export');

  if (mode === 'electrician_prices') {
    const rows = await getIsolatedPriceListService('electrician', {});
    sheet.columns = [
      { header: 'SKU', key: 'sku', width: 18 },
      { header: 'Tamil Name (தமிழ் பெயர்)', key: 'nameTa', width: 28 },
      { header: 'English Name', key: 'nameEn', width: 24 },
      { header: 'Category', key: 'category', width: 20 },
      { header: 'Brand', key: 'brand', width: 18 },
      { header: 'Size', key: 'size', width: 16 },
      { header: 'Unit', key: 'unit', width: 14 },
      { header: 'Electrician Price (₹)', key: 'electricianPrice', width: 20 },
    ];
    sheet.getRow(1).font = { bold: true };
    for (const r of rows) {
      sheet.addRow({
        sku: r.sku,
        nameTa: r.nameTa,
        nameEn: r.nameEn,
        category: r.categoryNameTa || r.categoryNameEn,
        brand: r.brandNameTa || r.brandNameEn || '-',
        size: r.size,
        unit: r.unitSymbol || r.unitNameEn || r.unitNameTa,
        electricianPrice: r.electricianPrice ?? 'Unavailable',
      });
    }
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  if (mode === 'customer_prices') {
    const rows = await getIsolatedPriceListService('customer', {});
    sheet.columns = [
      { header: 'SKU', key: 'sku', width: 18 },
      { header: 'Tamil Name (தமிழ் பெயர்)', key: 'nameTa', width: 28 },
      { header: 'English Name', key: 'nameEn', width: 24 },
      { header: 'Category', key: 'category', width: 20 },
      { header: 'Brand', key: 'brand', width: 18 },
      { header: 'Size', key: 'size', width: 16 },
      { header: 'Unit', key: 'unit', width: 14 },
      { header: 'Customer Price (₹)', key: 'customerPrice', width: 20 },
    ];
    sheet.getRow(1).font = { bold: true };
    for (const r of rows) {
      sheet.addRow({
        sku: r.sku,
        nameTa: r.nameTa,
        nameEn: r.nameEn,
        category: r.categoryNameTa || r.categoryNameEn,
        brand: r.brandNameTa || r.brandNameEn || '-',
        size: r.size,
        unit: r.unitSymbol || r.unitNameEn || r.unitNameTa,
        customerPrice: r.customerPrice ?? 'Unavailable',
      });
    }
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  // all_products or inventory
  const products = await Product.find()
    .populate('categoryId', 'nameTa nameEn')
    .populate('subcategoryId', 'nameTa nameEn')
    .populate('brandId', 'nameTa nameEn')
    .populate('baseUnitId', 'nameTa nameEn symbol')
    .lean();

  const variations = await ProductVariation.find()
    .populate('unitId', 'nameTa nameEn symbol')
    .lean();
  const varByProd = new Map<string, typeof variations>();
  for (const v of variations) {
    const key = v.productId.toString();
    const list = varByProd.get(key) || [];
    list.push(v);
    varByProd.set(key, list);
  }

  const canViewElec = hasPermission(user, PERMISSIONS.PRICE_VIEW_ELECTRICIAN);
  const canViewCust = hasPermission(user, PERMISSIONS.PRICE_VIEW_CUSTOMER);

  if (mode === 'inventory') {
    sheet.columns = [
      { header: 'Product SKU', key: 'productSku', width: 18 },
      { header: 'Variation SKU', key: 'variationSku', width: 18 },
      { header: 'Tamil Name', key: 'nameTa', width: 28 },
      { header: 'English Name', key: 'nameEn', width: 24 },
      { header: 'Size', key: 'size', width: 15 },
      { header: 'Unit', key: 'unit', width: 14 },
      { header: 'Current Stock', key: 'stock', width: 14 },
      { header: 'Status', key: 'status', width: 14 },
    ];
  } else {
    sheet.columns = [
      { header: 'Product SKU', key: 'productSku', width: 18 },
      { header: 'Variation SKU', key: 'variationSku', width: 18 },
      { header: 'Tamil Name (தமிழ் பெயர்)', key: 'nameTa', width: 28 },
      { header: 'English Name', key: 'nameEn', width: 24 },
      { header: 'Category', key: 'category', width: 18 },
      { header: 'Subcategory', key: 'subcategory', width: 18 },
      { header: 'Brand', key: 'brand', width: 16 },
      { header: 'Model Number', key: 'modelNumber', width: 16 },
      { header: 'Size', key: 'size', width: 15 },
      { header: 'Unit', key: 'unit', width: 14 },
      ...(canViewElec ? [{ header: 'Electrician Price (₹)', key: 'electricianPrice', width: 18 }] : []),
      ...(canViewCust ? [{ header: 'Customer Price (₹)', key: 'customerPrice', width: 18 }] : []),
      { header: 'Stock', key: 'stock', width: 12 },
      { header: 'Aliases', key: 'aliases', width: 24 },
    ];
  }

  sheet.getRow(1).font = { bold: true };

  for (const p of products) {
    const cat = p.categoryId as unknown as { nameTa?: string; nameEn?: string } | null;
    const sub = p.subcategoryId as unknown as { nameTa?: string; nameEn?: string } | null;
    const brand = p.brandId as unknown as { nameTa?: string; nameEn?: string } | null;
    const baseUnit = p.baseUnitId as unknown as { nameTa?: string; nameEn?: string; symbol?: string } | null;
    const pVars = varByProd.get(p._id.toString()) || [];

    if (p.hasVariations && pVars.length > 0) {
      for (const v of pVars) {
        const u = v.unitId as unknown as { nameTa?: string; nameEn?: string; symbol?: string } | null;
        sheet.addRow({
          productSku: p.sku,
          variationSku: v.sku,
          nameTa: p.nameTa,
          nameEn: p.nameEn,
          category: cat?.nameTa || cat?.nameEn || '',
          subcategory: sub?.nameTa || sub?.nameEn || '',
          brand: brand?.nameTa || brand?.nameEn || '',
          modelNumber: p.modelNumber,
          size: v.size,
          unit: u?.symbol || u?.nameEn || u?.nameTa || '',
          ...(canViewElec ? { electricianPrice: fromDecimal128(v.electricianPrice) ?? 'Unavailable' } : {}),
          ...(canViewCust ? { customerPrice: fromDecimal128(v.customerPrice) ?? 'Unavailable' } : {}),
          stock: v.stock,
          status: v.stock <= 0 ? 'Out of Stock' : 'In Stock',
          aliases: (p.searchAliases || []).join(', '),
        });
      }
    } else {
      sheet.addRow({
        productSku: p.sku,
        variationSku: '',
        nameTa: p.nameTa,
        nameEn: p.nameEn,
        category: cat?.nameTa || cat?.nameEn || '',
        subcategory: sub?.nameTa || sub?.nameEn || '',
        brand: brand?.nameTa || brand?.nameEn || '',
        modelNumber: p.modelNumber,
        size: p.baseSize || '-',
        unit: baseUnit?.symbol || baseUnit?.nameEn || baseUnit?.nameTa || '',
        ...(canViewElec ? { electricianPrice: fromDecimal128(p.baseElectricianPrice) ?? 'Unavailable' } : {}),
        ...(canViewCust ? { customerPrice: fromDecimal128(p.baseCustomerPrice) ?? 'Unavailable' } : {}),
        stock: p.baseStock,
        status: p.baseStock <= 0 ? 'Out of Stock' : 'In Stock',
        aliases: (p.searchAliases || []).join(', '),
      });
    }
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
