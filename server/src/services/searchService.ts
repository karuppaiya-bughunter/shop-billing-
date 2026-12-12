import mongoose from 'mongoose';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { Product, IProduct } from '../models/Product';
import { ProductVariation } from '../models/ProductVariation';
import { SearchAlias } from '../models/SearchAlias';
import { Subcategory } from '../models/Subcategory';
import {
  escapeRegex,
  fuzzyTokenMatch,
  normalizeTanglish,
  normalizeUnicode,
  tokenizeSearchQuery,
} from '../utils/searchNormalizer';

export async function syncProductSearchIndex(productId: mongoose.Types.ObjectId): Promise<void> {
  const product = await Product.findById(productId);
  if (!product) return;

  const [category, subcategory, brand, variations] = await Promise.all([
    Category.findById(product.categoryId).lean(),
    product.subcategoryId ? Subcategory.findById(product.subcategoryId).lean() : null,
    product.brandId ? Brand.findById(product.brandId).lean() : null,
    ProductVariation.find({ productId: product._id }).lean(),
  ]);

  const parts: string[] = [
    product.nameTa,
    product.nameEn,
    product.descriptionTa,
    product.descriptionEn,
    product.sku,
    product.modelNumber,
    product.baseSize || '',
    category?.nameTa || '',
    category?.nameEn || '',
    subcategory?.nameTa || '',
    subcategory?.nameEn || '',
    brand?.nameTa || '',
    brand?.nameEn || '',
    ...product.searchAliases,
  ];

  for (const v of variations) {
    parts.push(v.size, v.sku, v.descriptionTa || '', v.descriptionEn || '');
  }

  const normalizedRaw = normalizeUnicode(parts.filter(Boolean).join(' '));
  const normalizedFolded = normalizeTanglish(parts.filter(Boolean).join(' '));
  product.normalizedSearchText = `${normalizedRaw} ${normalizedFolded}`.trim();
  await product.save();

  // Sync SearchAlias documents cleanly
  const aliasDocs = product.searchAliases
    .map((term) => term.trim())
    .filter(Boolean)
    .map((term) => {
      const hasTamil = /[\u0B80-\u0BFF]/.test(term);
      return {
        productId: product._id,
        term,
        normalizedTerm: normalizeUnicode(term),
        foldedTerm: normalizeTanglish(term),
        language: (hasTamil ? 'ta' : 'tanglish') as 'ta' | 'en' | 'tanglish',
      };
    });

  await SearchAlias.deleteMany({ productId: product._id });
  if (aliasDocs.length > 0) {
    // Deduplicate normalized terms
    const uniqueMap = new Map<string, (typeof aliasDocs)[number]>();
    for (const doc of aliasDocs) {
      if (!uniqueMap.has(doc.normalizedTerm)) {
        uniqueMap.set(doc.normalizedTerm, doc);
      }
    }
    await SearchAlias.insertMany(Array.from(uniqueMap.values()));
  }
}

export interface SearchFilterOptions {
  q?: string;
  categoryId?: string;
  subcategoryId?: string;
  brandId?: string;
  isActive?: boolean;
  stockStatus?: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';
  lowStockThreshold?: number;
  page?: number;
  limit?: number;
}

export async function searchProductsService(options: SearchFilterOptions): Promise<{
  products: IProduct[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const page = Math.max(1, options.page || 1);
  const limit = Math.min(100, Math.max(1, options.limit || 20));
  const filter: Record<string, unknown> = {};

  if (options.categoryId) filter.categoryId = new mongoose.Types.ObjectId(options.categoryId);
  if (options.subcategoryId)
    filter.subcategoryId = new mongoose.Types.ObjectId(options.subcategoryId);
  if (options.brandId) filter.brandId = new mongoose.Types.ObjectId(options.brandId);
  if (typeof options.isActive === 'boolean') filter.isActive = options.isActive;

  const query = options.q ? options.q.trim() : '';

  // Fetch matching candidates when search query is present (supports Tamil, Tanglish, fuzzy, SKU, size)
  if (query) {
    const tokens = tokenizeSearchQuery(query);
    const normalizedQ = normalizeUnicode(query);
    const foldedQ = normalizeTanglish(query);
    const regexPatterns = Array.from(new Set([normalizedQ, foldedQ, ...tokens]))
      .filter((t) => t.length >= 1)
      .map((t) => new RegExp(escapeRegex(t), 'i'));

    // First try fast MongoDB regex OR match, then rank & also support fuzzy matching if needed
    const allCandidates = await Product.find(filter)
      .populate('categoryId', 'nameTa nameEn slug')
      .populate('subcategoryId', 'nameTa nameEn slug')
      .populate('brandId', 'nameTa nameEn slug')
      .populate('baseUnitId', 'nameTa nameEn symbol')
      .sort({ updatedAt: -1 })
      .lean();

    const scored: Array<{ product: unknown; score: number }> = [];

    for (const p of allCandidates) {
      const searchable = `${p.normalizedSearchText || ''} ${normalizeUnicode(p.nameTa)} ${normalizeUnicode(p.nameEn)} ${normalizeUnicode(p.sku)} ${normalizeUnicode(p.modelNumber)}`.trim();
      const targetTokens = searchable.split(/\s+/).filter(Boolean);

      let score = 0;
      if (normalizeUnicode(p.sku) === normalizedQ) score += 100;
      else if (normalizeUnicode(p.sku).includes(normalizedQ)) score += 60;

      if (normalizeUnicode(p.nameTa).includes(normalizedQ)) score += 50;
      if (normalizeUnicode(p.nameEn).includes(normalizedQ)) score += 50;
      if (p.searchAliases?.some((a) => normalizeUnicode(a) === normalizedQ)) score += 55;
      if (p.searchAliases?.some((a) => normalizeTanglish(a).includes(foldedQ))) score += 45;

      // Token matching (direct + Tanglish + Levenshtein fuzzy)
      const queryWordTokens = normalizeUnicode(query).split(/\s+/).filter(Boolean);
      let allTokensMatched = queryWordTokens.length > 0;
      for (const qt of queryWordTokens) {
        const matched =
          searchable.includes(qt) ||
          searchable.includes(normalizeTanglish(qt)) ||
          fuzzyTokenMatch(qt, targetTokens);
        if (matched) {
          score += 15;
        } else {
          allTokensMatched = false;
        }
      }

      if (!allTokensMatched && regexPatterns.some((rx) => rx.test(searchable))) {
        score += 5;
      }

      if (score > 0 && (allTokensMatched || score >= 15)) {
        scored.push({ product: p, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const total = scored.length;
    const paged = scored.slice((page - 1) * limit, page * limit).map((s) => s.product);

    return {
      products: paged as IProduct[],
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  const [total, products] = await Promise.all([
    Product.countDocuments(filter),
    Product.find(filter)
      .populate('categoryId', 'nameTa nameEn slug')
      .populate('subcategoryId', 'nameTa nameEn slug')
      .populate('brandId', 'nameTa nameEn slug')
      .populate('baseUnitId', 'nameTa nameEn symbol')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  return {
    products: products as unknown as IProduct[],
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getSearchSuggestionsService(q: string): Promise<
  Array<{
    productId: string;
    nameTa: string;
    nameEn: string;
    sku: string;
    primaryImageUrl: string;
  }>
> {
  if (!q.trim()) return [];
  const res = await searchProductsService({ q, isActive: true, page: 1, limit: 8 });
  return res.products.map((p) => ({
    productId: String((p as unknown as { _id: mongoose.Types.ObjectId })._id),
    nameTa: p.nameTa,
    nameEn: p.nameEn,
    sku: p.sku,
    primaryImageUrl: p.primaryImageUrl,
  }));
}
