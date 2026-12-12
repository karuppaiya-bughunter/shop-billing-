import mongoose, { Document, Schema } from 'mongoose';
import { Permission } from '../constants/permissions';

export interface IRole extends Document {
  name: 'admin' | 'staff';
  displayNameTa: string;
  displayNameEn: string;
  permissions: Permission[];
  description?: string;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<IRole>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      enum: ['admin', 'staff'],
      trim: true,
    },
    displayNameTa: { type: String, required: true, trim: true },
    displayNameEn: { type: String, required: true, trim: true },
    permissions: [{ type: String, required: true }],
    description: { type: String, trim: true, default: '' },
    isSystem: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Role = mongoose.model<IRole>('Role', RoleSchema);
