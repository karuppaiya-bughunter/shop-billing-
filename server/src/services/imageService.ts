import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary';
import { env } from '../config/env';
import { verifyImageMagicBytes } from '../middleware/upload';
import { BadRequestError } from '../utils/errors';

export interface StoredImageResult {
  url: string;
  publicId: string;
  storageProvider: 'cloudinary' | 'local';
}

export function getLocalUploadDir(): string {
  return path.resolve(process.cwd(), env.UPLOAD_DIR);
}

function getExtensionFromMime(mimetype: string): string {
  switch (mimetype) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    default:
      throw new BadRequestError('Unsupported image MIME type');
  }
}

export async function uploadImageBuffer(
  file: Express.Multer.File,
  folder = 'catalogue-products'
): Promise<StoredImageResult> {
  if (!verifyImageMagicBytes(file.buffer, file.mimetype)) {
    throw new BadRequestError(
      `Invalid or spoofed image file "${file.originalname}". Only genuine JPEG, PNG, and WEBP images are allowed.`
    );
  }

  if (isCloudinaryConfigured) {
    const result = await new Promise<{ secure_url: string; public_id: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder,
            resource_type: 'image',
            transformation: [{ quality: 'auto', fetch_format: 'auto', width: 1400, crop: 'limit' }],
          },
          (error, uploadResult) => {
            if (error || !uploadResult) {
              reject(error || new Error('Cloudinary upload failed'));
              return;
            }
            resolve({
              secure_url: uploadResult.secure_url,
              public_id: uploadResult.public_id,
            });
          }
        );
        stream.end(file.buffer);
      }
    );

    return {
      url: result.secure_url,
      publicId: result.public_id,
      storageProvider: 'cloudinary',
    };
  }

  // Local development storage fallback
  const uploadDir = getLocalUploadDir();
  await fs.mkdir(uploadDir, { recursive: true });
  const ext = getExtensionFromMime(file.mimetype);
  const safeName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  const fullPath = path.join(uploadDir, safeName);

  await fs.writeFile(fullPath, file.buffer);

  return {
    url: `/api/uploads/${safeName}`,
    publicId: safeName,
    storageProvider: 'local',
  };
}

export async function deleteStoredImage(
  publicId: string,
  storageProvider: 'cloudinary' | 'local'
): Promise<void> {
  if (!publicId) return;

  if (storageProvider === 'cloudinary' && isCloudinaryConfigured) {
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    } catch (err) {
      console.warn('[ImageService] Failed to delete Cloudinary asset:', publicId, err);
    }
    return;
  }

  if (storageProvider === 'local') {
    // Prevent path traversal by using basename only
    const safeFilename = path.basename(publicId);
    const fullPath = path.join(getLocalUploadDir(), safeFilename);
    try {
      await fs.unlink(fullPath);
    } catch {
      // File may already be removed
    }
  }
}
