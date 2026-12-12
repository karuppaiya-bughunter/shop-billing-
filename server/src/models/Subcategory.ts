import mongoose, { Document, Schema } from 'mongoose';

export interface ISubcategory extends Document {
  categoryId: mongoose.Types.ObjectId;
  nameTa: string;
  nameEn: string;
  slug: string;
  descriptionTa?: string;
  descriptionEn?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SubcategorySchema = new Schema<ISubcategory>(
  {
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },
    nameTa: { type: String, required: true, trim: true, maxlength: 120 },
    nameEn: { type: String, trim: true, maxlength: 120, default: '' },
    slug: { type: String, required: true, trim: true, lowercase: true },
    descriptionTa: { type: String, trim: true, default: '' },
    descriptionEn: { type: String, trim: true, default: '' },
    sortOrder: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

SubcategorySchema.index(
  { categoryId: 1, nameTa: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);
SubcategorySchema.index({ categoryId: 1, slug: 1 }, { unique: true });

export const Subcategory = mongoose.model<ISubcategory>('Subcategory', SubcategorySchema);
