import { NextFunction, Request, Response } from 'express';
import { ShopSetting } from '../models/ShopSetting';
import { deleteStoredImage, uploadImageBuffer } from '../services/imageService';
import { BadRequestError } from '../utils/errors';

export async function getShopSettings(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let settings = await ShopSetting.findOne({ key: 'default' }).lean();
    if (!settings) {
      const created = await ShopSetting.create({ key: 'default' });
      settings = created.toObject() as unknown as typeof settings;
    }
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}

export async function updateShopSettings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let settings = await ShopSetting.findOne({ key: 'default' });
    if (!settings) {
      settings = new ShopSetting({ key: 'default' });
    }

    const allowedFields = [
      'shopNameTa',
      'shopNameEn',
      'addressTa',
      'addressEn',
      'contactNumber',
      'email',
      'currencySymbol',
      'defaultLanguage',
      'theme',
      'lowStockThreshold',
      'allowNegativeStock',
      'pdfHeaderTa',
      'pdfHeaderEn',
    ] as const;

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        (settings as unknown as Record<string, unknown>)[field] = req.body[field];
      }
    }
    settings.updatedBy = req.user!.id as unknown as typeof settings.updatedBy;
    await settings.save();

    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}

export async function uploadShopLogo(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) throw new BadRequestError('No logo file uploaded');

    let settings = await ShopSetting.findOne({ key: 'default' });
    if (!settings) {
      settings = new ShopSetting({ key: 'default' });
    }

    if (settings.logoPublicId) {
      await deleteStoredImage(settings.logoPublicId, settings.logoStorageProvider || 'local');
    }

    const stored = await uploadImageBuffer(req.file, 'catalogue-shop-logo');
    settings.logoUrl = stored.url;
    settings.logoPublicId = stored.publicId;
    settings.logoStorageProvider = stored.storageProvider;
    settings.updatedBy = req.user!.id as unknown as typeof settings.updatedBy;
    await settings.save();

    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}
