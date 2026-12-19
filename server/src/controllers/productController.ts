import { NextFunction, Request, Response } from 'express';
import { Product } from '../models/Product';
import { ProductImage } from '../models/ProductImage';
import { deleteStoredImage, uploadImageBuffer } from '../services/imageService';
import {
  adjustStockService,
  createProductService,
  deleteProductSafelyService,
  deleteProductVariationSafelyService,
  getIsolatedPriceListService,
  listProductsWithDetails,
  serializeProductDetails,
  updateIndependentPricesService,
  updateProductService,
} from '../services/productService';
import { getSearchSuggestionsService } from '../services/searchService';
import { BadRequestError, NotFoundError } from '../utils/errors';

export async function listProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await listProductsWithDetails(
      {
        q: req.query.q ? String(req.query.q) : undefined,
        categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
        subcategoryId: req.query.subcategoryId ? String(req.query.subcategoryId) : undefined,
        brandId: req.query.brandId ? String(req.query.brandId) : undefined,
        isActive:
          req.query.isActive === 'true'
            ? true
            : req.query.isActive === 'false'
            ? false
            : undefined,
        stockStatus: req.query.stockStatus
          ? (String(req.query.stockStatus) as 'all' | 'in_stock' | 'low_stock' | 'out_of_stock')
          : 'all',
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
      },
      req.user!
    );
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function getSearchSuggestions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = req.query.q ? String(req.query.q) : '';
    const suggestions = await getSearchSuggestionsService(q);
    res.json({ success: true, items: suggestions });
  } catch (err) {
    next(err);
  }
}

export async function getProductById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const item = await serializeProductDetails(String(req.params.id), req.user!);
    res.json({ success: true, item });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const item = await createProductService(req.body, req.user!);
    res.status(201).json({ success: true, item });
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const item = await updateProductService(String(req.params.id), req.body, req.user!);
    res.json({ success: true, item });
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await deleteProductSafelyService(String(req.params.id));
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function deleteProductVariation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await deleteProductVariationSafelyService(
      String(req.params.id),
      String(req.params.variationId)
    );
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function uploadProductImages(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) throw new NotFoundError('Product not found');

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) throw new BadRequestError('No image files provided');

    const existingCount = await ProductImage.countDocuments({ productId: product._id });
    const createdImages = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const stored = await uploadImageBuffer(file, 'catalogue-products');
      const isPrimary = existingCount === 0 && i === 0;
      const doc = await ProductImage.create({
        productId: product._id,
        url: stored.url,
        publicId: stored.publicId,
        storageProvider: stored.storageProvider,
        sortOrder: existingCount + i,
        isPrimary,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
      });
      if (isPrimary) {
        product.primaryImageUrl = doc.url;
        await product.save();
      }
      createdImages.push(doc);
    }

    res.status(201).json({ success: true, items: createdImages });
  } catch (err) {
    next(err);
  }
}

export async function replaceProductImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const img = await ProductImage.findOne({
      _id: req.params.imageId,
      productId: req.params.id,
    });
    if (!img) throw new NotFoundError('Product image not found');
    if (!req.file) throw new BadRequestError('No replacement image provided');

    await deleteStoredImage(img.publicId, img.storageProvider);
    const stored = await uploadImageBuffer(req.file, 'catalogue-products');

    img.url = stored.url;
    img.publicId = stored.publicId;
    img.storageProvider = stored.storageProvider;
    img.originalName = req.file.originalname;
    img.mimeType = req.file.mimetype;
    img.sizeBytes = req.file.size;
    await img.save();

    if (img.isPrimary) {
      await Product.updateOne({ _id: img.productId }, { $set: { primaryImageUrl: img.url } });
    }

    res.json({ success: true, item: img });
  } catch (err) {
    next(err);
  }
}

export async function setPrimaryProductImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const img = await ProductImage.findOne({
      _id: req.params.imageId,
      productId: req.params.id,
    });
    if (!img) throw new NotFoundError('Product image not found');

    await ProductImage.updateMany({ productId: img.productId }, { $set: { isPrimary: false } });
    img.isPrimary = true;
    await img.save();
    await Product.updateOne({ _id: img.productId }, { $set: { primaryImageUrl: img.url } });

    res.json({ success: true, item: img });
  } catch (err) {
    next(err);
  }
}

export async function reorderProductImages(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { orderedImageIds } = req.body as { orderedImageIds: string[] };
    await Promise.all(
      orderedImageIds.map((imgId, index) =>
        ProductImage.updateOne(
          { _id: imgId, productId: req.params.id },
          { $set: { sortOrder: index } }
        )
      )
    );
    const images = await ProductImage.find({ productId: req.params.id }).sort({ sortOrder: 1 }).lean();
    res.json({ success: true, items: images });
  } catch (err) {
    next(err);
  }
}

export async function deleteProductImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const img = await ProductImage.findOne({
      _id: req.params.imageId,
      productId: req.params.id,
    });
    if (!img) throw new NotFoundError('Product image not found');

    const wasPrimary = img.isPrimary;
    await deleteStoredImage(img.publicId, img.storageProvider);
    await ProductImage.deleteOne({ _id: img._id });

    if (wasPrimary) {
      const nextImg = await ProductImage.findOne({ productId: req.params.id }).sort({ sortOrder: 1 });
      if (nextImg) {
        nextImg.isPrimary = true;
        await nextImg.save();
        await Product.updateOne({ _id: req.params.id }, { $set: { primaryImageUrl: nextImg.url } });
      } else {
        await Product.updateOne({ _id: req.params.id }, { $set: { primaryImageUrl: '' } });
      }
    }

    res.json({ success: true, deletedId: req.params.imageId });
  } catch (err) {
    next(err);
  }
}

export async function updatePrices(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const updated = await updateIndependentPricesService(String(req.params.id), req.body, req.user!);
    res.json({ success: true, item: updated });
  } catch (err) {
    next(err);
  }
}

export async function adjustStock(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tx = await adjustStockService(String(req.params.id), req.body, req.user!);
    res.json({ success: true, transaction: tx });
  } catch (err) {
    next(err);
  }
}

export async function getElectricianPriceList(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const items = await getIsolatedPriceListService('electrician', {
      q: req.query.q ? String(req.query.q) : undefined,
      categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
      subcategoryId: req.query.subcategoryId ? String(req.query.subcategoryId) : undefined,
      brandId: req.query.brandId ? String(req.query.brandId) : undefined,
      unitId: req.query.unitId ? String(req.query.unitId) : undefined,
      size: req.query.size ? String(req.query.size) : undefined,
    });
    res.json({ success: true, priceType: 'electrician', items });
  } catch (err) {
    next(err);
  }
}

export async function getCustomerPriceList(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const items = await getIsolatedPriceListService('customer', {
      q: req.query.q ? String(req.query.q) : undefined,
      categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
      subcategoryId: req.query.subcategoryId ? String(req.query.subcategoryId) : undefined,
      brandId: req.query.brandId ? String(req.query.brandId) : undefined,
      unitId: req.query.unitId ? String(req.query.unitId) : undefined,
      size: req.query.size ? String(req.query.size) : undefined,
    });
    res.json({ success: true, priceType: 'customer', items });
  } catch (err) {
    next(err);
  }
}
