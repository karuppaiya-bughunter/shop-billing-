import mongoose, { Document, Schema } from 'mongoose';

export interface IBrand extends Document {
  nameTa: string;
  nameEn: string;
  slug: string;
  description?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BrandSchema = new Schema<IBrand>(
  {
    nameTa: { type: String, required: true, trim: true, maxlength: 120 },
    nameEn: { type: String, trim: true, maxlength: 120, default: '' },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    description: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

BrandSchema.index({ nameTa: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const Brand = mongoose.model<IBrand>('Brand', BrandSchema);
