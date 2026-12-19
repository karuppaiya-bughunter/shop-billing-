import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { ProductVariation } from '../models/ProductVariation';
import { Subcategory } from '../models/Subcategory';
import { Unit } from '../models/Unit';
import { deleteStoredImage, uploadImageBuffer } from '../services/imageService';
import { syncProductSearchIndex } from '../services/searchService';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { createSlug } from '../utils/slug';

// --- CATEGORIES ---
export async function listCategories(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const activeOnly = req.query.activeOnly === 'true';
    const filter = activeOnly ? { isActive: true } : {};

    const [categories, productStats, subCounts] = await Promise.all([
      Category.find(filter).sort({ sortOrder: 1, nameTa: 1 }).lean(),
      Product.aggregate([
        { $sort: { updatedAt: -1 } },
        {
          $group: {
            _id: '$categoryId',
            count: { $sum: 1 },
            products: {
              $push: {
                _id: '$_id',
                nameTa: '$nameTa',
                nameEn: '$nameEn',
                sku: '$sku',
                imageUrl: '$primaryImageUrl',
              },
            },
          },
        },
      ]),
      Subcategory.aggregate([{ $group: { _id: '$categoryId', count: { $sum: 1 } } }]),
    ]);

    const prodMap = new Map(productStats.map((p) => [String(p._id), p.count as number]));
    const sampleProductsMap = new Map<
      string,
      Array<{ _id: string; nameTa: string; nameEn: string; sku: string; imageUrl: string }>
    >(
      productStats.map((p) => [
        String(p._id),
        ((p.products || []) as Array<{
          _id: mongoose.Types.ObjectId;
          nameTa: string;
          nameEn: string;
          sku: string;
          imageUrl?: string;
        }>)
          .slice(0, 8)
          .map((item) => ({
            _id: String(item._id),
            nameTa: item.nameTa || '',
            nameEn: item.nameEn || '',
            sku: item.sku || '',
            imageUrl: item.imageUrl || '',
          })),
      ])
    );
    const subMap = new Map(subCounts.map((s) => [String(s._id), s.count as number]));

    res.json({
      success: true,
      items: categories.map((c) => {
        const cid = c._id.toString();
        const sampleProducts = sampleProductsMap.get(cid) || [];
        const sampleProductImages = sampleProducts
          .map((sp) => sp.imageUrl)
          .filter((url) => Boolean(url));
        return {
          ...c,
          productCount: prodMap.get(cid) || 0,
          subcategoryCount: subMap.get(cid) || 0,
          sampleProductImages,
          sampleProducts,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { nameTa, nameEn, descriptionTa, descriptionEn, sortOrder, isActive } = req.body;
    const slugBase = createSlug(nameEn || nameTa);
    const slug = `${slugBase}`;

    const duplicate = await Category.findOne({
      $or: [
        { slug },
        { nameTa: new RegExp(`^${nameTa.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      ],
    }).lean();
    if (duplicate) {
      throw new ConflictError('A category with this name already exists');
    }

    const created = await Category.create({
      nameTa,
      nameEn: nameEn || '',
      slug,
      descriptionTa: descriptionTa || '',
      descriptionEn: descriptionEn || '',
      sortOrder: sortOrder ?? 0,
      isActive: isActive ?? true,
    });

    res.status(201).json({ success: true, item: created });
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const cat = await Category.findById(req.params.id);
    if (!cat) throw new NotFoundError('Category not found');

    const { nameTa, nameEn, descriptionTa, descriptionEn, sortOrder, isActive } = req.body;
    if (nameTa !== undefined) cat.nameTa = nameTa;
    if (nameEn !== undefined) cat.nameEn = nameEn;
    if (descriptionTa !== undefined) cat.descriptionTa = descriptionTa;
    if (descriptionEn !== undefined) cat.descriptionEn = descriptionEn;
    if (sortOrder !== undefined) cat.sortOrder = sortOrder;
    if (isActive !== undefined) cat.isActive = isActive;

    if (nameTa !== undefined || nameEn !== undefined) {
      cat.slug = createSlug(cat.nameEn || cat.nameTa);
    }

    await cat.save();

    const affectedProducts = await Product.find({ categoryId: cat._id }, '_id').lean();
    for (const p of affectedProducts) {
      await syncProductSearchIndex(p._id as mongoose.Types.ObjectId);
    }

    res.json({ success: true, item: cat });
  } catch (err) {
    next(err);
  }
}

export async function uploadCategoryImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cat = await Category.findById(req.params.id);
    if (!cat) throw new NotFoundError('Category not found');
    if (!req.file) throw new BadRequestError('No image file uploaded');

    if (cat.imagePublicId) {
      await deleteStoredImage(cat.imagePublicId, cat.imageStorageProvider || 'local');
    }

    const uploaded = await uploadImageBuffer(req.file, 'catalogue-categories');
    cat.imageUrl = uploaded.url;
    cat.imagePublicId = uploaded.publicId;
    cat.imageStorageProvider = uploaded.storageProvider;
    await cat.save();

    res.json({ success: true, item: cat });
  } catch (err) {
    next(err);
  }
}

export async function reorderCategories(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { orderedIds } = req.body as { orderedIds: string[] };
    await Promise.all(
      orderedIds.map((id, index) => Category.updateOne({ _id: id }, { $set: { sortOrder: index } }))
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function deleteCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { reassignToId } = req.body as { reassignToId?: string };

    const cat = await Category.findById(id);
    if (!cat) throw new NotFoundError('Category not found');

    const [linkedProducts, linkedSubcategories] = await Promise.all([
      Product.countDocuments({ categoryId: cat._id }),
      Subcategory.countDocuments({ categoryId: cat._id }),
    ]);

    if (linkedProducts > 0 || linkedSubcategories > 0) {
      if (!reassignToId) {
        throw new ConflictError(
          `Cannot delete category while ${linkedProducts} product(s) and ${linkedSubcategories} subcategory(ies) are linked. Provide a target category to reassign first.`
        );
      }
      if (reassignToId === id) {
        throw new BadRequestError('Cannot reassign to the same category being deleted');
      }
      const targetCat = await Category.findById(reassignToId);
      if (!targetCat) throw new NotFoundError('Target reassignment category not found');

      const affected = await Product.find({ categoryId: cat._id }, '_id').lean();
      await Promise.all([
        Product.updateMany({ categoryId: cat._id }, { $set: { categoryId: targetCat._id } }),
        Subcategory.updateMany({ categoryId: cat._id }, { $set: { categoryId: targetCat._id } }),
      ]);
      for (const p of affected) {
        await syncProductSearchIndex(p._id as mongoose.Types.ObjectId);
      }
    }

    if (cat.imagePublicId) {
      await deleteStoredImage(cat.imagePublicId, cat.imageStorageProvider || 'local');
    }
    await Category.deleteOne({ _id: cat._id });
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
}

// --- SUBCATEGORIES ---
export async function listSubcategories(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.categoryId) filter.categoryId = req.query.categoryId;
    if (req.query.activeOnly === 'true') filter.isActive = true;

    const [subcategories, productCounts] = await Promise.all([
      Subcategory.find(filter)
        .populate('categoryId', 'nameTa nameEn slug')
        .sort({ sortOrder: 1, nameTa: 1 })
        .lean(),
      Product.aggregate([
        { $match: { subcategoryId: { $ne: null } } },
        { $group: { _id: '$subcategoryId', count: { $sum: 1 } } },
      ]),
    ]);

    const prodMap = new Map(productCounts.map((p) => [String(p._id), p.count as number]));

    res.json({
      success: true,
      items: subcategories.map((s) => ({
        ...s,
        productCount: prodMap.get(s._id.toString()) || 0,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function createSubcategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { categoryId, nameTa, nameEn, descriptionTa, descriptionEn, sortOrder, isActive } =
      req.body;
    const parentCat = await Category.findById(categoryId).lean();
    if (!parentCat) throw new BadRequestError('Parent category does not exist');

    const slug = createSlug(nameEn || nameTa);
    const dup = await Subcategory.findOne({ categoryId, slug }).lean();
    if (dup) throw new ConflictError('Subcategory already exists under this category');

    const created = await Subcategory.create({
      categoryId,
      nameTa,
      nameEn: nameEn || '',
      slug,
      descriptionTa: descriptionTa || '',
      descriptionEn: descriptionEn || '',
      sortOrder: sortOrder ?? 0,
      isActive: isActive ?? true,
    });

    const populated = await Subcategory.findById(created._id)
      .populate('categoryId', 'nameTa nameEn slug')
      .lean();
    res.status(201).json({ success: true, item: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateSubcategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const sub = await Subcategory.findById(req.params.id);
    if (!sub) throw new NotFoundError('Subcategory not found');

    const { categoryId, nameTa, nameEn, descriptionTa, descriptionEn, sortOrder, isActive } =
      req.body;
    if (categoryId !== undefined) {
      const parentCat = await Category.findById(categoryId).lean();
      if (!parentCat) throw new BadRequestError('Parent category does not exist');
      sub.categoryId = new mongoose.Types.ObjectId(categoryId);
    }
    if (nameTa !== undefined) sub.nameTa = nameTa;
    if (nameEn !== undefined) sub.nameEn = nameEn;
    if (descriptionTa !== undefined) sub.descriptionTa = descriptionTa;
    if (descriptionEn !== undefined) sub.descriptionEn = descriptionEn;
    if (sortOrder !== undefined) sub.sortOrder = sortOrder;
    if (isActive !== undefined) sub.isActive = isActive;
    if (nameTa !== undefined || nameEn !== undefined) {
      sub.slug = createSlug(sub.nameEn || sub.nameTa);
    }

    await sub.save();

    const affected = await Product.find({ subcategoryId: sub._id }, '_id').lean();
    for (const p of affected) {
      await syncProductSearchIndex(p._id as mongoose.Types.ObjectId);
    }

    const populated = await Subcategory.findById(sub._id)
      .populate('categoryId', 'nameTa nameEn slug')
      .lean();
    res.json({ success: true, item: populated });
  } catch (err) {
    next(err);
  }
}

export async function reorderSubcategories(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { orderedIds } = req.body as { orderedIds: string[] };
    await Promise.all(
      orderedIds.map((id, index) =>
        Subcategory.updateOne({ _id: id }, { $set: { sortOrder: index } })
      )
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function deleteSubcategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const { reassignToId } = req.body as { reassignToId?: string };

    const sub = await Subcategory.findById(id);
    if (!sub) throw new NotFoundError('Subcategory not found');

    const linkedProducts = await Product.countDocuments({ subcategoryId: sub._id });
    if (linkedProducts > 0) {
      if (!reassignToId) {
        throw new ConflictError(
          `Cannot delete subcategory while ${linkedProducts} product(s) are linked. Provide a reassignment subcategory first.`
        );
      }
      if (reassignToId === id) {
        throw new BadRequestError('Cannot reassign to the same subcategory');
      }
      const targetSub = await Subcategory.findById(reassignToId);
      if (!targetSub) throw new NotFoundError('Target subcategory not found');

      const affected = await Product.find({ subcategoryId: sub._id }, '_id').lean();
      await Product.updateMany(
        { subcategoryId: sub._id },
        { $set: { subcategoryId: targetSub._id, categoryId: targetSub.categoryId } }
      );
      for (const p of affected) {
        await syncProductSearchIndex(p._id as mongoose.Types.ObjectId);
      }
    }

    await Subcategory.deleteOne({ _id: sub._id });
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
}

// --- BRANDS ---
export async function listBrands(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.activeOnly === 'true') filter.isActive = true;
    if (req.query.q) {
      const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ nameTa: rx }, { nameEn: rx }];
    }

    const [brands, productCounts] = await Promise.all([
      Brand.find(filter).sort({ nameTa: 1 }).lean(),
      Product.aggregate([
        { $match: { brandId: { $ne: null } } },
        { $group: { _id: '$brandId', count: { $sum: 1 } } },
      ]),
    ]);
    const prodMap = new Map(productCounts.map((p) => [String(p._id), p.count as number]));

    res.json({
      success: true,
      items: brands.map((b) => ({ ...b, productCount: prodMap.get(b._id.toString()) || 0 })),
    });
  } catch (err) {
    next(err);
  }
}

export async function createBrand(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { nameTa, nameEn, description, isActive } = req.body;
    const slug = createSlug(nameEn || nameTa);
    const dup = await Brand.findOne({ slug }).lean();
    if (dup) throw new ConflictError('Brand already exists');

    const created = await Brand.create({
      nameTa,
      nameEn: nameEn || '',
      slug,
      description: description || '',
      isActive: isActive ?? true,
    });
    res.status(201).json({ success: true, item: created });
  } catch (err) {
    next(err);
  }
}

export async function updateBrand(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const brand = await Brand.findById(req.params.id);
    if (!brand) throw new NotFoundError('Brand not found');

    const { nameTa, nameEn, description, isActive } = req.body;
    if (nameTa !== undefined) brand.nameTa = nameTa;
    if (nameEn !== undefined) brand.nameEn = nameEn;
    if (description !== undefined) brand.description = description;
    if (isActive !== undefined) brand.isActive = isActive;
    if (nameTa !== undefined || nameEn !== undefined) {
      brand.slug = createSlug(brand.nameEn || brand.nameTa);
    }

    await brand.save();

    const affected = await Product.find({ brandId: brand._id }, '_id').lean();
    for (const p of affected) {
      await syncProductSearchIndex(p._id as mongoose.Types.ObjectId);
    }
    res.json({ success: true, item: brand });
  } catch (err) {
    next(err);
  }
}

export async function deleteBrand(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const brand = await Brand.findById(id);
    if (!brand) throw new NotFoundError('Brand not found');

    const linkedProducts = await Product.countDocuments({ brandId: brand._id });
    if (linkedProducts > 0) {
      throw new ConflictError(
        `Cannot delete brand because ${linkedProducts} product(s) are assigned to it. Deactivate it or reassign those products first.`
      );
    }
    await Brand.deleteOne({ _id: brand._id });
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
}

// --- UNITS ---
export async function listUnits(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const filter = req.query.activeOnly === 'true' ? { isActive: true } : {};
    const [units, prodCounts, varCounts] = await Promise.all([
      Unit.find(filter).sort({ nameEn: 1 }).lean(),
      Product.aggregate([
        { $match: { baseUnitId: { $ne: null } } },
        { $group: { _id: '$baseUnitId', count: { $sum: 1 } } },
      ]),
      ProductVariation.aggregate([{ $group: { _id: '$unitId', count: { $sum: 1 } } }]),
    ]);
    const pMap = new Map(prodCounts.map((x) => [String(x._id), x.count as number]));
    const vMap = new Map(varCounts.map((x) => [String(x._id), x.count as number]));

    res.json({
      success: true,
      items: units.map((u) => ({
        ...u,
        usageCount: (pMap.get(u._id.toString()) || 0) + (vMap.get(u._id.toString()) || 0),
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function createUnit(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { nameTa, nameEn, symbol, isActive } = req.body;
    const slug = createSlug(nameEn);
    const dup = await Unit.findOne({ slug }).lean();
    if (dup) throw new ConflictError('Unit already exists');

    const created = await Unit.create({
      nameTa,
      nameEn,
      symbol: symbol || '',
      slug,
      isActive: isActive ?? true,
    });
    res.status(201).json({ success: true, item: created });
  } catch (err) {
    next(err);
  }
}

export async function updateUnit(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const unit = await Unit.findById(req.params.id);
    if (!unit) throw new NotFoundError('Unit not found');

    const { nameTa, nameEn, symbol, isActive } = req.body;
    if (nameTa !== undefined) unit.nameTa = nameTa;
    if (nameEn !== undefined) {
      unit.nameEn = nameEn;
      unit.slug = createSlug(nameEn);
    }
    if (symbol !== undefined) unit.symbol = symbol;
    if (isActive !== undefined) unit.isActive = isActive;

    await unit.save();
    res.json({ success: true, item: unit });
  } catch (err) {
    next(err);
  }
}

export async function deleteUnit(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { reassignToId } = req.body as { reassignToId?: string };

    const unit = await Unit.findById(id);
    if (!unit) throw new NotFoundError('Unit not found');

    const [usedInProducts, usedInVariations] = await Promise.all([
      Product.countDocuments({ baseUnitId: unit._id }),
      ProductVariation.countDocuments({ unitId: unit._id }),
    ]);

    if (usedInProducts > 0 || usedInVariations > 0) {
      if (!reassignToId) {
        throw new ConflictError(
          `Cannot delete unit because it is used in ${usedInProducts} product(s) and ${usedInVariations} variation(s). Provide a replacement unit first.`
        );
      }
      if (reassignToId === id) {
        throw new BadRequestError('Cannot reassign to the same unit');
      }
      const targetUnit = await Unit.findById(reassignToId);
      if (!targetUnit) throw new NotFoundError('Target replacement unit not found');

      await Promise.all([
        Product.updateMany({ baseUnitId: unit._id }, { $set: { baseUnitId: targetUnit._id } }),
        ProductVariation.updateMany({ unitId: unit._id }, { $set: { unitId: targetUnit._id } }),
      ]);
    }

    await Unit.deleteOne({ _id: unit._id });
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
}
