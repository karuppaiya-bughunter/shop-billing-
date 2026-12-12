import mongoose, { Document, Schema } from 'mongoose';

export interface IShopSetting extends Document {
  key: string;
  shopNameTa: string;
  shopNameEn: string;
  logoUrl: string;
  logoPublicId: string;
  logoStorageProvider: 'cloudinary' | 'local';
  addressTa: string;
  addressEn: string;
  contactNumber: string;
  email: string;
  currencySymbol: string;
  defaultLanguage: 'ta' | 'en';
  theme: 'light' | 'slate';
  lowStockThreshold: number;
  allowNegativeStock: boolean;
  pdfHeaderTa: string;
  pdfHeaderEn: string;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ShopSettingSchema = new Schema<IShopSetting>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    shopNameTa: { type: String, trim: true, default: 'மின்சாரம் & குழாய் பொருட்கள் கடை' },
    shopNameEn: { type: String, trim: true, default: 'Electrical & Plumbing Shop' },
    logoUrl: { type: String, trim: true, default: '' },
    logoPublicId: { type: String, trim: true, default: '' },
    logoStorageProvider: { type: String, enum: ['cloudinary', 'local'], default: 'local' },
    addressTa: { type: String, trim: true, default: '' },
    addressEn: { type: String, trim: true, default: '' },
    contactNumber: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    currencySymbol: { type: String, trim: true, default: '₹' },
    defaultLanguage: { type: String, enum: ['ta', 'en'], default: 'ta' },
    theme: { type: String, enum: ['light', 'slate'], default: 'light' },
    lowStockThreshold: { type: Number, min: 0, max: 10000, default: 5 },
    allowNegativeStock: { type: Boolean, default: false },
    pdfHeaderTa: { type: String, trim: true, default: 'உள் கடை விலை பட்டியல்' },
    pdfHeaderEn: { type: String, trim: true, default: 'Internal Shop Price List' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'AdminUser' },
  },
  { timestamps: true }
);

export const ShopSetting = mongoose.model<IShopSetting>('ShopSetting', ShopSettingSchema);
