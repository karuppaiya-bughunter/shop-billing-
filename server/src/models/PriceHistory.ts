import mongoose, { Document, Schema } from 'mongoose';

export interface IPriceHistory extends Document {
  productId: mongoose.Types.ObjectId;
  variationId?: mongoose.Types.ObjectId | null;
  sku: string;
  previousElectricianPrice: mongoose.Types.Decimal128 | null;
  newElectricianPrice: mongoose.Types.Decimal128 | null;
  previousCustomerPrice: mongoose.Types.Decimal128 | null;
  newCustomerPrice: mongoose.Types.Decimal128 | null;
  priceTypeChanged: 'electrician' | 'customer' | 'both' | 'initial';
  changedBy: mongoose.Types.ObjectId;
  source: 'manual' | 'excel_import' | 'pdf_import';
  reason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PriceHistorySchema = new Schema<IPriceHistory>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variationId: { type: Schema.Types.ObjectId, ref: 'ProductVariation', default: null, index: true },
    sku: { type: String, required: true, trim: true, uppercase: true, index: true },
    previousElectricianPrice: { type: Schema.Types.Decimal128, default: null },
    newElectricianPrice: { type: Schema.Types.Decimal128, default: null },
    previousCustomerPrice: { type: Schema.Types.Decimal128, default: null },
    newCustomerPrice: { type: Schema.Types.Decimal128, default: null },
    priceTypeChanged: {
      type: String,
      enum: ['electrician', 'customer', 'both', 'initial'],
      required: true,
      index: true,
    },
    changedBy: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    source: { type: String, enum: ['manual', 'excel_import', 'pdf_import'], default: 'manual' },
    reason: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

PriceHistorySchema.index({ createdAt: -1 });

export const PriceHistory = mongoose.model<IPriceHistory>('PriceHistory', PriceHistorySchema);
