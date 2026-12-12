import mongoose, { Document, Schema } from 'mongoose';

export interface IProductVariation extends Document {
  productId: mongoose.Types.ObjectId;
  size: string;
  unitId: mongoose.Types.ObjectId;
  sku: string;
  electricianPrice: mongoose.Types.Decimal128 | null;
  customerPrice: mongoose.Types.Decimal128 | null;
  stock: number;
  descriptionTa?: string;
  descriptionEn?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProductVariationSchema = new Schema<IProductVariation>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    size: { type: String, required: true, trim: true, maxlength: 100 },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit', required: true, index: true },
    sku: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
    electricianPrice: { type: Schema.Types.Decimal128, default: null },
    customerPrice: { type: Schema.Types.Decimal128, default: null },
    stock: { type: Number, required: true, default: 0, min: 0 },
    descriptionTa: { type: String, trim: true, maxlength: 500, default: '' },
    descriptionEn: { type: String, trim: true, maxlength: 500, default: '' },
    isActive: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

ProductVariationSchema.index({ productId: 1, sortOrder: 1 });

export const ProductVariation = mongoose.model<IProductVariation>(
  'ProductVariation',
  ProductVariationSchema
);
