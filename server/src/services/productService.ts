import mongoose from 'mongoose';
import { PERMISSIONS } from '../constants/permissions';
import { AuthenticatedUser } from '../middleware/auth';
import { hasPermission } from '../middleware/rbac';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { InventoryTransaction } from '../models/InventoryTransaction';
import { PriceHistory } from '../models/PriceHistory';
import { Product } from '../models/Product';
import { ProductImage } from '../models/ProductImage';
import { ProductVariation } from '../models/ProductVariation';
import { ShopSetting } from '../models/ShopSetting';
import { Subcategory } from '../models/Subcategory';
import { Unit } from '../models/Unit';
import { decimalsEqual, fromDecimal128, toDecimal128 } from '../utils/decimal';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';
import { deleteStoredImage } from './imageService';
import { searchProductsService, syncProductSearchIndex } from './searchService';

export interface VariationInput {
  _id?: string;
  size: string;
  unitId: string;
  sku: string;
  electricianPrice?: string | number | null;
  customerPrice?: string | number | null;
  stock?: number;
  descriptionTa?: string;
  descriptionEn?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface ProductCreateInput {
  nameTa: string;
  nameEn?: string;
  descriptionTa?: string;
  descriptionEn?: string;
  sku: string;
  modelNumber?: string;
  categoryId: string;
  subcategoryId?: string | null;
  brandId?: string | null;
  searchAliases?: string[];
  hasVariations: boolean;
  baseUnitId?: string | null;
  baseSize?: string;
  baseElectricianPrice?: string | number | null;
  baseCustomerPrice?: string | number | null;
  baseStock?: number;
  isActive?: boolean;
  variations?: VariationInput[];
}

async function validateProductReferences(input: {
  categoryId?: string;
  subcategoryId?: string | null;
  brandId?: string | null;
  baseUnitId?: string | null;
  variationUnitIds?: string[];
}): Promise<void> {
  if (input.categoryId) {
    const cat = await Category.findById(input.categoryId).lean();
    if (!cat) throw new BadRequestError('Selected category does not exist');
  }
  if (input.subcategoryId) {
    const sub = await Subcategory.findById(input.subcategoryId).lean();
    if (!sub) throw new BadRequestError('Selected subcategory does not exist');
    if (input.categoryId && sub.categoryId.toString() !== input.categoryId) {
      throw new BadRequestError('Selected subcategory does not belong to the chosen category');
    }
  }
  if (input.brandId) {
    const brand = await Brand.findById(input.brandId).lean();
    if (!brand) throw new BadRequestError('Selected brand does not exist');
  }
  const unitIds = Array.from(
    new Set([input.baseUnitId, ...(input.variationUnitIds || [])].filter(Boolean) as string[])
  );
  if (unitIds.length > 0) {
    const foundUnits = await Unit.countDocuments({ _id: { $in: unitIds } });
    if (foundUnits !== unitIds.length) {
      throw new BadRequestError('One or more selected units do not exist');
    }
  }
}

export async function serializeProductDetails(
  productId: mongoose.Types.ObjectId | string,
  user: AuthenticatedUser
) {
  const product = await Product.findById(productId)
    .populate('categoryId', 'nameTa nameEn slug')
    .populate('subcategoryId', 'nameTa nameEn slug')
    .populate('brandId', 'nameTa nameEn slug')
    .populate('baseUnitId', 'nameTa nameEn symbol')
    .lean();

  if (!product) {
    throw new NotFoundError('Product not found');
  }

  const [variations, images] = await Promise.all([
    ProductVariation.find({ productId: product._id })
      .populate('unitId', 'nameTa nameEn symbol')
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean(),
    ProductImage.find({ productId: product._id }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
  ]);

  const canViewElectrician = hasPermission(user, PERMISSIONS.PRICE_VIEW_ELECTRICIAN);
  const canViewCustomer = hasPermission(user, PERMISSIONS.PRICE_VIEW_CUSTOMER);

  return {
    ...product,
    baseElectricianPrice: canViewElectrician ? fromDecimal128(product.baseElectricianPrice) : undefined,
    baseCustomerPrice: canViewCustomer ? fromDecimal128(product.baseCustomerPrice) : undefined,
    variations: variations.map((v) => ({
      ...v,
      electricianPrice: canViewElectrician ? fromDecimal128(v.electricianPrice) : undefined,
      customerPrice: canViewCustomer ? fromDecimal128(v.customerPrice) : undefined,
    })),
    images,
  };
}

export async function listProductsWithDetails(
  query: {
    q?: string;
    categoryId?: string;
    subcategoryId?: string;
    brandId?: string;
    isActive?: boolean;
    stockStatus?: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';
    page?: number;
    limit?: number;
  },
  user: AuthenticatedUser
) {
  const settings = await ShopSetting.findOne({ key: 'default' }).lean();
  const lowStockThreshold = settings?.lowStockThreshold ?? 5;

  const result = await searchProductsService({
    ...query,
    lowStockThreshold,
  });

  const productIds = result.products.map((p) => (p as unknown as { _id: mongoose.Types.ObjectId })._id);

  const [allVariations, allImages] = await Promise.all([
    ProductVariation.find({ productId: { $in: productIds } })
      .populate('unitId', 'nameTa nameEn symbol')
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean(),
    ProductImage.find({ productId: { $in: productIds } }).sort({ sortOrder: 1 }).lean(),
  ]);

  const varByProduct = new Map<string, typeof allVariations>();
  for (const v of allVariations) {
    const key = v.productId.toString();
    const list = varByProduct.get(key) || [];
    list.push(v);
    varByProduct.set(key, list);
  }

  const imgByProduct = new Map<string, typeof allImages>();
  for (const img of allImages) {
    const key = img.productId.toString();
    const list = imgByProduct.get(key) || [];
    list.push(img);
    imgByProduct.set(key, list);
  }

  const canViewElectrician = hasPermission(user, PERMISSIONS.PRICE_VIEW_ELECTRICIAN);
  const canViewCustomer = hasPermission(user, PERMISSIONS.PRICE_VIEW_CUSTOMER);

  let items = result.products.map((p) => {
    const pid = (p as unknown as { _id: mongoose.Types.ObjectId })._id.toString();
    const vars = varByProduct.get(pid) || [];
    const imgs = imgByProduct.get(pid) || [];

    const totalStock = p.hasVariations
      ? vars.reduce((sum, v) => sum + (v.isActive ? v.stock : 0), 0)
      : p.baseStock;

    return {
      ...p,
      baseElectricianPrice: canViewElectrician ? fromDecimal128(p.baseElectricianPrice) : undefined,
      baseCustomerPrice: canViewCustomer ? fromDecimal128(p.baseCustomerPrice) : undefined,
      variations: vars.map((v) => ({
        ...v,
        electricianPrice: canViewElectrician ? fromDecimal128(v.electricianPrice) : undefined,
        customerPrice: canViewCustomer ? fromDecimal128(v.customerPrice) : undefined,
      })),
      images: imgs,
      totalStock,
      stockState:
        totalStock <= 0 ? 'out_of_stock' : totalStock <= lowStockThreshold ? 'low_stock' : 'in_stock',
    };
  });

  if (query.stockStatus && query.stockStatus !== 'all') {
    items = items.filter((item) => item.stockState === query.stockStatus);
  }

  return {
    items,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    },
    lowStockThreshold,
  };
}

export async function createProductService(input: ProductCreateInput, user: AuthenticatedUser) {
  await validateProductReferences({
    categoryId: input.categoryId,
    subcategoryId: input.subcategoryId,
    brandId: input.brandId,
    baseUnitId: input.baseUnitId,
    variationUnitIds: input.variations?.map((v) => v.unitId),
  });

  const normalizedSku = input.sku.trim().toUpperCase();
  const existingSku = await Product.findOne({ sku: normalizedSku }).lean();
  if (existingSku) {
    throw new ConflictError(`Product SKU "${normalizedSku}" already exists`);
  }

  // Check duplicate SKUs among variations and existing variations
  const variationSkus = (input.variations || []).map((v) => v.sku.trim().toUpperCase());
  if (new Set(variationSkus).size !== variationSkus.length) {
    throw new BadRequestError('Duplicate variation SKUs found within the same product');
  }
  if (variationSkus.length > 0) {
    const conflictVar = await ProductVariation.findOne({ sku: { $in: variationSkus } }).lean();
    if (conflictVar) {
      throw new ConflictError(`Variation SKU "${conflictVar.sku}" already exists`);
    }
  }

  const canSetElectrician = hasPermission(user, PERMISSIONS.PRICE_EDIT_ELECTRICIAN);
  const canSetCustomer = hasPermission(user, PERMISSIONS.PRICE_EDIT_CUSTOMER);

  const product = await Product.create({
    nameTa: input.nameTa,
    nameEn: input.nameEn || '',
    descriptionTa: input.descriptionTa || '',
    descriptionEn: input.descriptionEn || '',
    sku: normalizedSku,
    modelNumber: input.modelNumber || '',
    categoryId: input.categoryId,
    subcategoryId: input.subcategoryId || null,
    brandId: input.brandId || null,
    searchAliases: input.searchAliases || [],
    hasVariations: input.hasVariations,
    baseUnitId: input.hasVariations ? null : input.baseUnitId || null,
    baseSize: input.hasVariations ? '' : input.baseSize || '',
    baseElectricianPrice:
      !input.hasVariations && canSetElectrician ? toDecimal128(input.baseElectricianPrice) : null,
    baseCustomerPrice:
      !input.hasVariations && canSetCustomer ? toDecimal128(input.baseCustomerPrice) : null,
    baseStock: input.hasVariations ? 0 : input.baseStock ?? 0,
    isActive: input.isActive ?? true,
    createdBy: user.id,
    updatedBy: user.id,
  });

  if (input.hasVariations && input.variations && input.variations.length > 0) {
    const createdVariations = await ProductVariation.insertMany(
      input.variations.map((v, idx) => ({
        productId: product._id,
        size: v.size.trim(),
        unitId: v.unitId,
        sku: v.sku.trim().toUpperCase(),
        electricianPrice: canSetElectrician ? toDecimal128(v.electricianPrice) : null,
        customerPrice: canSetCustomer ? toDecimal128(v.customerPrice) : null,
        stock: v.stock ?? 0,
        descriptionTa: v.descriptionTa || '',
        descriptionEn: v.descriptionEn || '',
        isActive: v.isActive ?? true,
        sortOrder: v.sortOrder ?? idx,
      }))
    );

    const priceLogs = createdVariations
      .filter((v) => v.electricianPrice !== null || v.customerPrice !== null)
      .map((v) => ({
        productId: product._id,
        variationId: v._id,
        sku: v.sku,
        previousElectricianPrice: null,
        newElectricianPrice: v.electricianPrice,
        previousCustomerPrice: null,
        newCustomerPrice: v.customerPrice,
        priceTypeChanged: 'initial' as const,
        changedBy: user.id,
        source: 'manual' as const,
        reason: 'Initial variation creation',
      }));
    if (priceLogs.length > 0) {
      await PriceHistory.insertMany(priceLogs);
    }

    const stockLogs = createdVariations
      .filter((v) => v.stock > 0)
      .map((v) => ({
        productId: product._id,
        variationId: v._id,
        sku: v.sku,
        changeType: 'initial' as const,
        quantityChange: v.stock,
        previousStock: 0,
        newStock: v.stock,
        remarks: 'Initial variation stock',
        performedBy: user.id,
      }));
    if (stockLogs.length > 0) {
      await InventoryTransaction.insertMany(stockLogs);
    }
  } else if (!input.hasVariations) {
    if (product.baseElectricianPrice !== null || product.baseCustomerPrice !== null) {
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
        source: 'manual',
        reason: 'Initial product creation',
      });
    }
    if (product.baseStock > 0) {
      await InventoryTransaction.create({
        productId: product._id,
        variationId: null,
        sku: product.sku,
        changeType: 'initial',
        quantityChange: product.baseStock,
        previousStock: 0,
        newStock: product.baseStock,
        remarks: 'Initial product stock',
        performedBy: user.id,
      });
    }
  }

  await syncProductSearchIndex(product._id as mongoose.Types.ObjectId);
  return serializeProductDetails(product._id as mongoose.Types.ObjectId, user);
}

export async function updateProductService(
  productId: string,
  input: Partial<ProductCreateInput>,
  user: AuthenticatedUser
) {
  const product = await Product.findById(productId);
  if (!product) throw new NotFoundError('Product not found');

  await validateProductReferences({
    categoryId: input.categoryId || product.categoryId.toString(),
    subcategoryId:
      input.subcategoryId !== undefined
        ? input.subcategoryId
        : product.subcategoryId?.toString() || null,
    brandId: input.brandId !== undefined ? input.brandId : product.brandId?.toString() || null,
    baseUnitId:
      input.baseUnitId !== undefined ? input.baseUnitId : product.baseUnitId?.toString() || null,
    variationUnitIds: input.variations?.map((v) => v.unitId),
  });

  if (input.sku && input.sku.trim().toUpperCase() !== product.sku) {
    const normalizedSku = input.sku.trim().toUpperCase();
    const exists = await Product.findOne({ sku: normalizedSku, _id: { $ne: product._id } }).lean();
    if (exists) throw new ConflictError(`Product SKU "${normalizedSku}" already exists`);
    product.sku = normalizedSku;
  }

  if (input.nameTa !== undefined) product.nameTa = input.nameTa;
  if (input.nameEn !== undefined) product.nameEn = input.nameEn;
  if (input.descriptionTa !== undefined) product.descriptionTa = input.descriptionTa;
  if (input.descriptionEn !== undefined) product.descriptionEn = input.descriptionEn;
  if (input.modelNumber !== undefined) product.modelNumber = input.modelNumber;
  if (input.categoryId !== undefined)
    product.categoryId = new mongoose.Types.ObjectId(input.categoryId);
  if (input.subcategoryId !== undefined) {
    product.subcategoryId = input.subcategoryId
      ? new mongoose.Types.ObjectId(input.subcategoryId)
      : null;
  }
  if (input.brandId !== undefined) {
    product.brandId = input.brandId ? new mongoose.Types.ObjectId(input.brandId) : null;
  }
  if (input.searchAliases !== undefined) product.searchAliases = input.searchAliases;
  if (input.isActive !== undefined) product.isActive = input.isActive;
  if (input.hasVariations !== undefined) product.hasVariations = input.hasVariations;

  const canEditElectrician = hasPermission(user, PERMISSIONS.PRICE_EDIT_ELECTRICIAN);
  const canEditCustomer = hasPermission(user, PERMISSIONS.PRICE_EDIT_CUSTOMER);

  if (!product.hasVariations) {
    if (input.baseUnitId !== undefined) {
      product.baseUnitId = input.baseUnitId ? new mongoose.Types.ObjectId(input.baseUnitId) : null;
    }
    if (input.baseSize !== undefined) product.baseSize = input.baseSize;

    const prevElec = product.baseElectricianPrice ?? null;
    const prevCust = product.baseCustomerPrice ?? null;
    let elecChanged = false;
    let custChanged = false;

    if (input.baseElectricianPrice !== undefined) {
      const nextElec = toDecimal128(input.baseElectricianPrice);
      if (!decimalsEqual(prevElec, nextElec)) {
        if (!canEditElectrician) {
          throw new ForbiddenError('You do not have permission to edit electrician price');
        }
        product.baseElectricianPrice = nextElec;
        elecChanged = true;
      }
    }

    if (input.baseCustomerPrice !== undefined) {
      const nextCust = toDecimal128(input.baseCustomerPrice);
      if (!decimalsEqual(prevCust, nextCust)) {
        if (!canEditCustomer) {
          throw new ForbiddenError('You do not have permission to edit customer price');
        }
        product.baseCustomerPrice = nextCust;
        custChanged = true;
      }
    }

    if (elecChanged || custChanged) {
      await PriceHistory.create({
        productId: product._id,
        variationId: null,
        sku: product.sku,
        previousElectricianPrice: prevElec,
        newElectricianPrice: product.baseElectricianPrice ?? null,
        previousCustomerPrice: prevCust,
        newCustomerPrice: product.baseCustomerPrice ?? null,
        priceTypeChanged: elecChanged && custChanged ? 'both' : elecChanged ? 'electrician' : 'customer',
        changedBy: user.id,
        source: 'manual',
        reason: 'Product update',
      });
    }
  }

  product.updatedBy = new mongoose.Types.ObjectId(user.id);
  await product.save();

  // Upsert variations if provided
  if (input.variations !== undefined) {
    const incomingSkus = input.variations.map((v) => v.sku.trim().toUpperCase());
    if (new Set(incomingSkus).size !== incomingSkus.length) {
      throw new BadRequestError('Duplicate variation SKUs found');
    }

    const existingVars = await ProductVariation.find({ productId: product._id });
    const existingById = new Map(existingVars.map((v) => [v._id.toString(), v]));
    const keepIds = new Set<string>();

    for (let idx = 0; idx < input.variations.length; idx++) {
      const vIn = input.variations[idx];
      const normVarSku = vIn.sku.trim().toUpperCase();

      // Check SKU uniqueness across OTHER variations in DB
      const duplicateGlobal = await ProductVariation.findOne({
        sku: normVarSku,
        ...(vIn._id ? { _id: { $ne: vIn._id } } : {}),
      }).lean();
      if (duplicateGlobal) {
        throw new ConflictError(`Variation SKU "${normVarSku}" already exists`);
      }

      if (vIn._id && existingById.has(vIn._id)) {
        const existing = existingById.get(vIn._id)!;
        keepIds.add(existing._id.toString());

        const prevElec = existing.electricianPrice;
        const prevCust = existing.customerPrice;
        let elecChanged = false;
        let custChanged = false;

        if (vIn.electricianPrice !== undefined) {
          const nextElec = toDecimal128(vIn.electricianPrice);
          if (!decimalsEqual(prevElec, nextElec)) {
            if (!canEditElectrician) {
              throw new ForbiddenError('You do not have permission to edit electrician price');
            }
            existing.electricianPrice = nextElec;
            elecChanged = true;
          }
        }
        if (vIn.customerPrice !== undefined) {
          const nextCust = toDecimal128(vIn.customerPrice);
          if (!decimalsEqual(prevCust, nextCust)) {
            if (!canEditCustomer) {
              throw new ForbiddenError('You do not have permission to edit customer price');
            }
            existing.customerPrice = nextCust;
            custChanged = true;
          }
        }

        existing.size = vIn.size.trim();
        existing.unitId = new mongoose.Types.ObjectId(vIn.unitId);
        existing.sku = normVarSku;
        existing.descriptionTa = vIn.descriptionTa ?? existing.descriptionTa;
        existing.descriptionEn = vIn.descriptionEn ?? existing.descriptionEn;
        existing.isActive = vIn.isActive ?? existing.isActive;
        existing.sortOrder = vIn.sortOrder ?? idx;
        await existing.save();

        if (elecChanged || custChanged) {
          await PriceHistory.create({
            productId: product._id,
            variationId: existing._id,
            sku: existing.sku,
            previousElectricianPrice: prevElec,
            newElectricianPrice: existing.electricianPrice,
            previousCustomerPrice: prevCust,
            newCustomerPrice: existing.customerPrice,
            priceTypeChanged:
              elecChanged && custChanged ? 'both' : elecChanged ? 'electrician' : 'customer',
            changedBy: user.id,
            source: 'manual',
            reason: 'Variation price update',
          });
        }
      } else {
        const created = await ProductVariation.create({
          productId: product._id,
          size: vIn.size.trim(),
          unitId: vIn.unitId,
          sku: normVarSku,
          electricianPrice: canEditElectrician ? toDecimal128(vIn.electricianPrice) : null,
          customerPrice: canEditCustomer ? toDecimal128(vIn.customerPrice) : null,
          stock: vIn.stock ?? 0,
          descriptionTa: vIn.descriptionTa || '',
          descriptionEn: vIn.descriptionEn || '',
          isActive: vIn.isActive ?? true,
          sortOrder: vIn.sortOrder ?? idx,
        });
        keepIds.add(created._id.toString());

        if (created.electricianPrice !== null || created.customerPrice !== null) {
          await PriceHistory.create({
            productId: product._id,
            variationId: created._id,
            sku: created.sku,
            previousElectricianPrice: null,
            newElectricianPrice: created.electricianPrice,
            previousCustomerPrice: null,
            newCustomerPrice: created.customerPrice,
            priceTypeChanged: 'initial',
            changedBy: user.id,
            source: 'manual',
            reason: 'Added variation',
          });
        }
      }
    }

    // Remove variations omitted from the update payload
    const removedIds = existingVars
      .filter((v) => !keepIds.has(v._id.toString()))
      .map((v) => v._id);
    if (removedIds.length > 0) {
      await ProductVariation.deleteMany({ _id: { $in: removedIds } });
    }
  }

  await syncProductSearchIndex(product._id as mongoose.Types.ObjectId);
  return serializeProductDetails(product._id as mongoose.Types.ObjectId, user);
}

export async function updateIndependentPricesService(
  productId: string,
  payload: {
    variationId?: string | null;
    electricianPrice?: string | null;
    customerPrice?: string | null;
    reason?: string;
  },
  user: AuthenticatedUser
) {
  const canEditElectrician = hasPermission(user, PERMISSIONS.PRICE_EDIT_ELECTRICIAN);
  const canEditCustomer = hasPermission(user, PERMISSIONS.PRICE_EDIT_CUSTOMER);

  if (payload.electricianPrice !== undefined && !canEditElectrician) {
    throw new ForbiddenError('You do not have permission to edit electrician prices');
  }
  if (payload.customerPrice !== undefined && !canEditCustomer) {
    throw new ForbiddenError('You do not have permission to edit customer prices');
  }

  const product = await Product.findById(productId);
  if (!product) throw new NotFoundError('Product not found');

  if (payload.variationId) {
    const variation = await ProductVariation.findOne({
      _id: payload.variationId,
      productId: product._id,
    });
    if (!variation) throw new NotFoundError('Product variation not found');

    const prevElec = variation.electricianPrice;
    const prevCust = variation.customerPrice;
    let elecChanged = false;
    let custChanged = false;

    if (payload.electricianPrice !== undefined) {
      const nextElec = toDecimal128(payload.electricianPrice);
      if (!decimalsEqual(prevElec, nextElec)) {
        variation.electricianPrice = nextElec;
        elecChanged = true;
      }
    }
    if (payload.customerPrice !== undefined) {
      const nextCust = toDecimal128(payload.customerPrice);
      if (!decimalsEqual(prevCust, nextCust)) {
        variation.customerPrice = nextCust;
        custChanged = true;
      }
    }

    if (elecChanged || custChanged) {
      await variation.save();
      await PriceHistory.create({
        productId: product._id,
        variationId: variation._id,
        sku: variation.sku,
        previousElectricianPrice: prevElec,
        newElectricianPrice: variation.electricianPrice,
        previousCustomerPrice: prevCust,
        newCustomerPrice: variation.customerPrice,
        priceTypeChanged:
          elecChanged && custChanged ? 'both' : elecChanged ? 'electrician' : 'customer',
        changedBy: user.id,
        source: 'manual',
        reason: payload.reason || '',
      });
    }

    return {
      variationId: variation._id.toString(),
      sku: variation.sku,
      electricianPrice: fromDecimal128(variation.electricianPrice),
      customerPrice: fromDecimal128(variation.customerPrice),
    };
  }

  // Base product without variation
  const prevElec = product.baseElectricianPrice ?? null;
  const prevCust = product.baseCustomerPrice ?? null;
  let elecChanged = false;
  let custChanged = false;

  if (payload.electricianPrice !== undefined) {
    const nextElec = toDecimal128(payload.electricianPrice);
    if (!decimalsEqual(prevElec, nextElec)) {
      product.baseElectricianPrice = nextElec;
      elecChanged = true;
    }
  }
  if (payload.customerPrice !== undefined) {
    const nextCust = toDecimal128(payload.customerPrice);
    if (!decimalsEqual(prevCust, nextCust)) {
      product.baseCustomerPrice = nextCust;
      custChanged = true;
    }
  }

  if (elecChanged || custChanged) {
    product.updatedBy = new mongoose.Types.ObjectId(user.id);
    await product.save();
    await PriceHistory.create({
      productId: product._id,
      variationId: null,
      sku: product.sku,
      previousElectricianPrice: prevElec,
      newElectricianPrice: product.baseElectricianPrice ?? null,
      previousCustomerPrice: prevCust,
      newCustomerPrice: product.baseCustomerPrice ?? null,
      priceTypeChanged:
        elecChanged && custChanged ? 'both' : elecChanged ? 'electrician' : 'customer',
      changedBy: user.id,
      source: 'manual',
      reason: payload.reason || '',
    });
  }

  return {
    productId: product._id.toString(),
    sku: product.sku,
    electricianPrice: fromDecimal128(product.baseElectricianPrice),
    customerPrice: fromDecimal128(product.baseCustomerPrice),
  };
}

export async function adjustStockService(
  productId: string,
  payload: {
    variationId?: string | null;
    changeType: 'add' | 'reduce' | 'adjustment';
    quantity: number;
    remarks?: string;
    idempotencyKey?: string;
  },
  user: AuthenticatedUser
) {
  if (payload.idempotencyKey) {
    const existingTx = await InventoryTransaction.findOne({
      idempotencyKey: payload.idempotencyKey,
    }).lean();
    if (existingTx) {
      return existingTx;
    }
  }

  const [product, settings] = await Promise.all([
    Product.findById(productId),
    ShopSetting.findOne({ key: 'default' }).lean(),
  ]);
  if (!product) throw new NotFoundError('Product not found');
  const allowNegative = settings?.allowNegativeStock ?? false;

  if (payload.variationId) {
    const variation = await ProductVariation.findOne({
      _id: payload.variationId,
      productId: product._id,
    });
    if (!variation) throw new NotFoundError('Product variation not found');

    const previousStock = variation.stock;
    let newStock = previousStock;
    if (payload.changeType === 'add') newStock = previousStock + payload.quantity;
    else if (payload.changeType === 'reduce') newStock = previousStock - payload.quantity;
    else newStock = payload.quantity;

    if (newStock < 0 && !allowNegative) {
      throw new BadRequestError(
        `Insufficient stock. Current stock is ${previousStock}; cannot reduce by ${payload.quantity}.`
      );
    }

    variation.stock = Math.max(0, newStock);
    await variation.save();

    return InventoryTransaction.create({
      productId: product._id,
      variationId: variation._id,
      sku: variation.sku,
      changeType: payload.changeType,
      quantityChange: newStock - previousStock,
      previousStock,
      newStock: variation.stock,
      remarks: payload.remarks || '',
      performedBy: user.id,
      ...(payload.idempotencyKey ? { idempotencyKey: payload.idempotencyKey } : {}),
    });
  }

  const previousStock = product.baseStock;
  let newStock = previousStock;
  if (payload.changeType === 'add') newStock = previousStock + payload.quantity;
  else if (payload.changeType === 'reduce') newStock = previousStock - payload.quantity;
  else newStock = payload.quantity;

  if (newStock < 0 && !allowNegative) {
    throw new BadRequestError(
      `Insufficient stock. Current stock is ${previousStock}; cannot reduce by ${payload.quantity}.`
    );
  }

  product.baseStock = Math.max(0, newStock);
  product.updatedBy = new mongoose.Types.ObjectId(user.id);
  await product.save();

  return InventoryTransaction.create({
    productId: product._id,
    variationId: null,
    sku: product.sku,
    changeType: payload.changeType,
    quantityChange: newStock - previousStock,
    previousStock,
    newStock: product.baseStock,
    remarks: payload.remarks || '',
    performedBy: user.id,
    ...(payload.idempotencyKey ? { idempotencyKey: payload.idempotencyKey } : {}),
  });
}

export async function deleteProductSafelyService(productId: string) {
  const product = await Product.findById(productId);
  if (!product) throw new NotFoundError('Product not found');

  const images = await ProductImage.find({ productId: product._id }).lean();
  for (const img of images) {
    await deleteStoredImage(img.publicId, img.storageProvider);
  }

  await Promise.all([
    ProductVariation.deleteMany({ productId: product._id }),
    ProductImage.deleteMany({ productId: product._id }),
    Product.deleteOne({ _id: product._id }),
  ]);
  // Note: PriceHistory and InventoryTransaction records are intentionally preserved for audit trail
  return { deletedId: productId };
}

export async function deleteProductVariationSafelyService(
  productId: string,
  variationId: string
) {
  const product = await Product.findById(productId);
  if (!product) throw new NotFoundError('Product not found');

  const variation = await ProductVariation.findOne({
    _id: variationId,
    productId: product._id,
  });
  if (!variation) throw new NotFoundError('Product variation not found');

  await ProductVariation.deleteOne({ _id: variation._id });

  const remaining = await ProductVariation.countDocuments({ productId: product._id });
  if (remaining === 0) {
    await deleteProductSafelyService(productId);
    return {
      deletedProductId: productId,
      deletedVariationId: variationId,
      productDeleted: true,
    };
  }

  await syncProductSearchIndex(product._id as mongoose.Types.ObjectId);
  return {
    deletedProductId: productId,
    deletedVariationId: variationId,
    productDeleted: false,
  };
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

export async function getIsolatedPriceListService(
  priceType: 'electrician' | 'customer',
  filters: {
    q?: string;
    categoryId?: string;
    subcategoryId?: string;
    brandId?: string;
    unitId?: string;
    size?: string;
  }
): Promise<PriceListRow[]> {
  const searchResult = await searchProductsService({
    q: filters.q,
    categoryId: filters.categoryId,
    subcategoryId: filters.subcategoryId,
    brandId: filters.brandId,
    isActive: true,
    page: 1,
    limit: 2000,
  });

  const productIds = searchResult.products.map(
    (p) => (p as unknown as { _id: mongoose.Types.ObjectId })._id
  );
  const variations = await ProductVariation.find({
    productId: { $in: productIds },
    isActive: true,
  })
    .populate('unitId', 'nameTa nameEn symbol')
    .sort({ sortOrder: 1 })
    .lean();

  const varsByProduct = new Map<string, typeof variations>();
  for (const v of variations) {
    const key = v.productId.toString();
    const list = varsByProduct.get(key) || [];
    list.push(v);
    varsByProduct.set(key, list);
  }

  const rows: PriceListRow[] = [];

  for (const p of searchResult.products) {
    const prod = p as unknown as {
      _id: mongoose.Types.ObjectId;
      sku: string;
      nameTa: string;
      nameEn: string;
      hasVariations: boolean;
      baseSize?: string;
      baseStock: number;
      baseElectricianPrice?: mongoose.Types.Decimal128 | null;
      baseCustomerPrice?: mongoose.Types.Decimal128 | null;
      categoryId?: { nameTa?: string; nameEn?: string };
      subcategoryId?: { nameTa?: string; nameEn?: string } | null;
      brandId?: { nameTa?: string; nameEn?: string } | null;
      baseUnitId?: { _id?: mongoose.Types.ObjectId; nameTa?: string; nameEn?: string; symbol?: string } | null;
    };

    const pid = prod._id.toString();
    const prodVars = varsByProduct.get(pid) || [];

    if (prod.hasVariations && prodVars.length > 0) {
      for (const v of prodVars) {
        const unit = v.unitId as unknown as {
          _id?: mongoose.Types.ObjectId;
          nameTa?: string;
          nameEn?: string;
          symbol?: string;
        } | null;

        if (filters.unitId && unit?._id?.toString() !== filters.unitId) continue;
        if (filters.size && !v.size.toLowerCase().includes(filters.size.toLowerCase())) continue;

        const row: PriceListRow = {
          productId: pid,
          variationId: v._id.toString(),
          sku: v.sku,
          nameTa: prod.nameTa,
          nameEn: prod.nameEn,
          categoryNameTa: prod.categoryId?.nameTa || '',
          categoryNameEn: prod.categoryId?.nameEn || '',
          subcategoryNameTa: prod.subcategoryId?.nameTa || '',
          subcategoryNameEn: prod.subcategoryId?.nameEn || '',
          brandNameTa: prod.brandId?.nameTa || '',
          brandNameEn: prod.brandId?.nameEn || '',
          size: v.size,
          unitNameTa: unit?.nameTa || '',
          unitNameEn: unit?.nameEn || '',
          unitSymbol: unit?.symbol || '',
          stock: v.stock,
        };

        // Strict isolation: attach ONLY the requested price type
        if (priceType === 'electrician') {
          row.electricianPrice = fromDecimal128(v.electricianPrice);
        } else {
          row.customerPrice = fromDecimal128(v.customerPrice);
        }
        rows.push(row);
      }
    } else {
      if (filters.unitId && prod.baseUnitId?._id?.toString() !== filters.unitId) continue;
      if (filters.size && !(prod.baseSize || '').toLowerCase().includes(filters.size.toLowerCase()))
        continue;

      const row: PriceListRow = {
        productId: pid,
        variationId: null,
        sku: prod.sku,
        nameTa: prod.nameTa,
        nameEn: prod.nameEn,
        categoryNameTa: prod.categoryId?.nameTa || '',
        categoryNameEn: prod.categoryId?.nameEn || '',
        subcategoryNameTa: prod.subcategoryId?.nameTa || '',
        subcategoryNameEn: prod.subcategoryId?.nameEn || '',
        brandNameTa: prod.brandId?.nameTa || '',
        brandNameEn: prod.brandId?.nameEn || '',
        size: prod.baseSize || '-',
        unitNameTa: prod.baseUnitId?.nameTa || '',
        unitNameEn: prod.baseUnitId?.nameEn || '',
        unitSymbol: prod.baseUnitId?.symbol || '',
        stock: prod.baseStock,
      };

      if (priceType === 'electrician') {
        row.electricianPrice = fromDecimal128(prod.baseElectricianPrice);
      } else {
        row.customerPrice = fromDecimal128(prod.baseCustomerPrice);
      }
      rows.push(row);
    }
  }

  return rows;
}
