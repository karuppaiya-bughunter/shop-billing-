import mongoose, { Document, Schema } from 'mongoose';

export interface ICategory extends Document {
  nameTa: string;
  nameEn: string;
  slug: string;
  descriptionTa?: string;
  descriptionEn?: string;
  imageUrl?: string;
  imagePublicId?: string;
  imageStorageProvider?: 'cloudinary' | 'local';
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategory>(
  {
    nameTa: { type: String, required: true, trim: true, maxlength: 120 },
    nameEn: { type: String, trim: true, maxlength: 120, default: '' },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    descriptionTa: { type: String, trim: true, default: '' },
    descriptionEn: { type: String, trim: true, default: '' },
    imageUrl: { type: String, trim: true, default: '' },
    imagePublicId: { type: String, trim: true, default: '' },
    imageStorageProvider: { type: String, enum: ['cloudinary', 'local'], default: 'local' },
    sortOrder: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

CategorySchema.index({ nameTa: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const Category = mongoose.model<ICategory>('Category', CategorySchema);
