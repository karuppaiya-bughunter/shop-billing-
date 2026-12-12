import mongoose, { Document, Schema } from 'mongoose';

export interface IUnit extends Document {
  nameTa: string;
  nameEn: string;
  symbol: string;
  slug: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UnitSchema = new Schema<IUnit>(
  {
    nameTa: { type: String, required: true, trim: true, maxlength: 60 },
    nameEn: { type: String, required: true, trim: true, maxlength: 60 },
    symbol: { type: String, trim: true, maxlength: 20, default: '' },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

UnitSchema.index({ nameEn: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const Unit = mongoose.model<IUnit>('Unit', UnitSchema);
