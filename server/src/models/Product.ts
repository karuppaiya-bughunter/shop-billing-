import mongoose, { Document, Schema } from 'mongoose';

export interface IProduct extends Document {
  nameTa: string;
  nameEn: string;
  descriptionTa: string;
  descriptionEn: string;
  sku: string;
  modelNumber: string;
  categoryId: mongoose.Types.ObjectId;
  subcategoryId?: mongoose.Types.ObjectId | null;
  brandId?: mongoose.Types.ObjectId | null;
  primaryImageUrl: string;
  searchAliases: string[];
  normalizedSearchText: string;
  hasVariations: boolean;
  // Used when a product has no variations; independent Decimal128 fields
  baseUnitId?: mongoose.Types.ObjectId | null;
  baseSize?: string;
  baseElectricianPrice?: mongoose.Types.Decimal128 | null;
  baseCustomerPrice?: mongoose.Types.Decimal128 | null;
  baseStock: number;
  isActive: boolean;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    nameTa: { type: String, required: true, trim: true, maxlength: 200 },
    nameEn: { type: String, trim: true, maxlength: 200, default: '' },
    descriptionTa: { type: String, trim: true, maxlength: 2000, default: '' },
    descriptionEn: { type: String, trim: true, maxlength: 2000, default: '' },
    sku: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
    modelNumber: { type: String, trim: true, default: '', index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    subcategoryId: { type: Schema.Types.ObjectId, ref: 'Subcategory', default: null, index: true },
    brandId: { type: Schema.Types.ObjectId, ref: 'Brand', default: null, index: true },
    primaryImageUrl: { type: String, trim: true, default: '' },
    searchAliases: [{ type: String, trim: true }],
    normalizedSearchText: { type: String, default: '', index: true },
    hasVariations: { type: Boolean, default: false },
    baseUnitId: { type: Schema.Types.ObjectId, ref: 'Unit', default: null },
    baseSize: { type: String, trim: true, default: '' },
    baseElectricianPrice: { type: Schema.Types.Decimal128, default: null },
    baseCustomerPrice: { type: Schema.Types.Decimal128, default: null },
    baseStock: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'AdminUser' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'AdminUser' },
  },
  { timestamps: true }
);

ProductSchema.index({ nameTa: 1, nameEn: 1 });
ProductSchema.index({ categoryId: 1, subcategoryId: 1, isActive: 1 });
ProductSchema.index({ updatedAt: -1 });

export const Product = mongoose.model<IProduct>('Product', ProductSchema);
