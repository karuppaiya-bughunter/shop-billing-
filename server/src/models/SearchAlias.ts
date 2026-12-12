import mongoose, { Document, Schema } from 'mongoose';

export interface ISearchAlias extends Document {
  productId: mongoose.Types.ObjectId;
  term: string;
  normalizedTerm: string;
  foldedTerm: string;
  language: 'ta' | 'en' | 'tanglish';
  createdAt: Date;
  updatedAt: Date;
}

const SearchAliasSchema = new Schema<ISearchAlias>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    term: { type: String, required: true, trim: true, maxlength: 150 },
    normalizedTerm: { type: String, required: true, trim: true, index: true },
    foldedTerm: { type: String, required: true, trim: true, index: true },
    language: { type: String, enum: ['ta', 'en', 'tanglish'], default: 'tanglish' },
  },
  { timestamps: true }
);

SearchAliasSchema.index({ productId: 1, normalizedTerm: 1 }, { unique: true });

export const SearchAlias = mongoose.model<ISearchAlias>('SearchAlias', SearchAliasSchema);
