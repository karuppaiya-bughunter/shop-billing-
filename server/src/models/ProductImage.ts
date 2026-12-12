import mongoose, { Document, Schema } from 'mongoose';

export interface IProductImage extends Document {
  productId: mongoose.Types.ObjectId;
  url: string;
  publicId: string;
  storageProvider: 'cloudinary' | 'local';
  sortOrder: number;
  isPrimary: boolean;
  originalName?: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProductImageSchema = new Schema<IProductImage>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    storageProvider: { type: String, enum: ['cloudinary', 'local'], required: true, default: 'local' },
    sortOrder: { type: Number, default: 0, index: true },
    isPrimary: { type: Boolean, default: false, index: true },
    originalName: { type: String, trim: true, default: '' },
    mimeType: { type: String, trim: true, default: '' },
    sizeBytes: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const ProductImage = mongoose.model<IProductImage>('ProductImage', ProductImageSchema);
