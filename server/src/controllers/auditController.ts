import { NextFunction, Request, Response } from 'express';
import { PERMISSIONS } from '../constants/permissions';
import { hasPermission } from '../middleware/rbac';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { InventoryTransaction } from '../models/InventoryTransaction';
import { PriceHistory } from '../models/PriceHistory';
import { Product } from '../models/Product';
import { ProductVariation } from '../models/ProductVariation';
import { ShopSetting } from '../models/ShopSetting';
import { Subcategory } from '../models/Subcategory';
import { fromDecimal128 } from '../utils/decimal';

export async function getDashboardStats(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await ShopSetting.findOne({ key: 'default' }).lean();
    const threshold = settings?.lowStockThreshold ?? 5;

    const [
      totalProducts,
      totalCategories,
      totalSubcategories,
      totalVariations,
      totalBrands,
      standaloneProducts,
      variations,
      recentlyAddedProducts,
      recentlyUpdatedProducts,
      recentPriceChanges,
    ] = await Promise.all([
      Product.countDocuments(),
      Category.countDocuments(),
      Subcategory.countDocuments(),
      ProductVariation.countDocuments(),
      Brand.countDocuments(),
      Product.find({ hasVariations: false, isActive: true }, 'baseStock').lean(),
      ProductVariation.find({ isActive: true }, 'stock').lean(),
      Product.find()
        .populate('categoryId', 'nameTa nameEn')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      Product.find()
        .populate('categoryId', 'nameTa nameEn')
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
      PriceHistory.find()
        .populate('productId', 'nameTa nameEn sku')
        .populate('changedBy', 'name email role')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    const stockValues = [
      ...standaloneProducts.map((p) => p.baseStock),
      ...variations.map((v) => v.stock),
    ];

    const outOfStockCount = stockValues.filter((s) => s <= 0).length;
    const lowStockCount = stockValues.filter((s) => s > 0 && s <= threshold).length;

    const canViewElec = hasPermission(req.user, PERMISSIONS.PRICE_VIEW_ELECTRICIAN);
    const canViewCust = hasPermission(req.user, PERMISSIONS.PRICE_VIEW_CUSTOMER);

    res.json({
      success: true,
      stats: {
        totalProducts,
        totalCategories,
        totalSubcategories,
        totalVariations,
        totalBrands,
        lowStockCount,
        outOfStockCount,
        lowStockThreshold: threshold,
      },
      recentlyAddedProducts,
      recentlyUpdatedProducts,
      recentPriceChanges: recentPriceChanges.map((ph) => ({
        ...ph,
        previousElectricianPrice: canViewElec ? fromDecimal128(ph.previousElectricianPrice) : undefined,
        newElectricianPrice: canViewElec ? fromDecimal128(ph.newElectricianPrice) : undefined,
        previousCustomerPrice: canViewCust ? fromDecimal128(ph.previousCustomerPrice) : undefined,
        newCustomerPrice: canViewCust ? fromDecimal128(ph.newCustomerPrice) : undefined,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function getPriceHistory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.productId) filter.productId = req.query.productId;
    if (req.query.variationId) filter.variationId = req.query.variationId;
    if (req.query.changedBy) filter.changedBy = req.query.changedBy;
    if (req.query.priceTypeChanged) filter.priceTypeChanged = req.query.priceTypeChanged;
    if (req.query.sku) {
      filter.sku = new RegExp(
        String(req.query.sku).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
    }
    if (req.query.fromDate || req.query.toDate) {
      const dateFilter: Record<string, Date> = {};
      if (req.query.fromDate) dateFilter.$gte = new Date(String(req.query.fromDate));
      if (req.query.toDate) {
        const end = new Date(String(req.query.toDate));
        end.setHours(23, 59, 59, 999);
        dateFilter.$lte = end;
      }
      filter.createdAt = dateFilter;
    }

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));

    const [total, items] = await Promise.all([
      PriceHistory.countDocuments(filter),
      PriceHistory.find(filter)
        .populate('productId', 'nameTa nameEn sku isActive')
        .populate('variationId', 'size sku')
        .populate('changedBy', 'name email role')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const canViewElec = hasPermission(req.user, PERMISSIONS.PRICE_VIEW_ELECTRICIAN);
    const canViewCust = hasPermission(req.user, PERMISSIONS.PRICE_VIEW_CUSTOMER);

    res.json({
      success: true,
      items: items.map((ph) => ({
        ...ph,
        previousElectricianPrice: canViewElec ? fromDecimal128(ph.previousElectricianPrice) : undefined,
        newElectricianPrice: canViewElec ? fromDecimal128(ph.newElectricianPrice) : undefined,
        previousCustomerPrice: canViewCust ? fromDecimal128(ph.previousCustomerPrice) : undefined,
        newCustomerPrice: canViewCust ? fromDecimal128(ph.newCustomerPrice) : undefined,
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getInventoryOverview(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await ShopSetting.findOne({ key: 'default' }).lean();
    const threshold = settings?.lowStockThreshold ?? 5;
    const statusFilter = req.query.status ? String(req.query.status) : 'all';
    const q = req.query.q ? String(req.query.q).trim().toLowerCase() : '';

    const [products, variations] = await Promise.all([
      Product.find()
        .populate('categoryId', 'nameTa nameEn')
        .populate('baseUnitId', 'nameTa nameEn symbol')
        .lean(),
      ProductVariation.find().populate('unitId', 'nameTa nameEn symbol').lean(),
    ]);

    const varByProd = new Map<string, typeof variations>();
    for (const v of variations) {
      const key = v.productId.toString();
      const list = varByProd.get(key) || [];
      list.push(v);
      varByProd.set(key, list);
    }

    const items: Array<Record<string, unknown>> = [];
    for (const p of products) {
      const cat = p.categoryId as unknown as { nameTa?: string; nameEn?: string } | null;
      const baseUnit = p.baseUnitId as unknown as { nameTa?: string; nameEn?: string; symbol?: string } | null;
      const pVars = varByProd.get(p._id.toString()) || [];

      if (p.hasVariations && pVars.length > 0) {
        for (const v of pVars) {
          const u = v.unitId as unknown as { nameTa?: string; nameEn?: string; symbol?: string } | null;
          const stockState =
            v.stock <= 0 ? 'out_of_stock' : v.stock <= threshold ? 'low_stock' : 'in_stock';
          items.push({
            productId: p._id.toString(),
            variationId: v._id.toString(),
            sku: v.sku,
            nameTa: p.nameTa,
            nameEn: p.nameEn,
            categoryNameTa: cat?.nameTa || '',
            categoryNameEn: cat?.nameEn || '',
            size: v.size,
            unitLabel: u?.symbol || u?.nameEn || u?.nameTa || '',
            stock: v.stock,
            stockState,
          });
        }
      } else {
        const stockState =
          p.baseStock <= 0 ? 'out_of_stock' : p.baseStock <= threshold ? 'low_stock' : 'in_stock';
        items.push({
          productId: p._id.toString(),
          variationId: null,
          sku: p.sku,
          nameTa: p.nameTa,
          nameEn: p.nameEn,
          categoryNameTa: cat?.nameTa || '',
          categoryNameEn: cat?.nameEn || '',
          size: p.baseSize || '-',
          unitLabel: baseUnit?.symbol || baseUnit?.nameEn || baseUnit?.nameTa || '',
          stock: p.baseStock,
          stockState,
        });
      }
    }

    const filtered = items.filter((item) => {
      if (statusFilter !== 'all' && item.stockState !== statusFilter) return false;
      if (q) {
        const hay = `${item.sku} ${item.nameTa} ${item.nameEn} ${item.size}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    res.json({
      success: true,
      lowStockThreshold: threshold,
      items: filtered,
    });
  } catch (err) {
    next(err);
  }
}

export async function getInventoryTransactions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.productId) filter.productId = req.query.productId;
    if (req.query.variationId) filter.variationId = req.query.variationId;
    if (req.query.sku) {
      filter.sku = new RegExp(
        String(req.query.sku).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
    }

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));

    const [total, items] = await Promise.all([
      InventoryTransaction.countDocuments(filter),
      InventoryTransaction.find(filter)
        .populate('productId', 'nameTa nameEn sku')
        .populate('variationId', 'size sku')
        .populate('performedBy', 'name email role')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    res.json({
      success: true,
      items,
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
}
