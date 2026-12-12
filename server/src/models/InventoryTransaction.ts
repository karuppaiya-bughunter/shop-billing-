import mongoose, { Document, Schema } from 'mongoose';

export interface IInventoryTransaction extends Document {
  productId: mongoose.Types.ObjectId;
  variationId?: mongoose.Types.ObjectId | null;
  sku: string;
  changeType: 'add' | 'reduce' | 'adjustment' | 'initial';
  quantityChange: number;
  previousStock: number;
  newStock: number;
  remarks?: string;
  performedBy: mongoose.Types.ObjectId;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryTransactionSchema = new Schema<IInventoryTransaction>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variationId: { type: Schema.Types.ObjectId, ref: 'ProductVariation', default: null, index: true },
    sku: { type: String, required: true, trim: true, uppercase: true, index: true },
    changeType: {
      type: String,
      enum: ['add', 'reduce', 'adjustment', 'initial'],
      required: true,
    },
    quantityChange: { type: Number, required: true },
    previousStock: { type: Number, required: true, min: 0 },
    newStock: { type: Number, required: true, min: 0 },
    remarks: { type: String, trim: true, maxlength: 500, default: '' },
    performedBy: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    idempotencyKey: { type: String, trim: true, sparse: true, unique: true },
  },
  { timestamps: true }
);

InventoryTransactionSchema.index({ createdAt: -1 });

export const InventoryTransaction = mongoose.model<IInventoryTransaction>(
  'InventoryTransaction',
  InventoryTransactionSchema
);
