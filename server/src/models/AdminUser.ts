import mongoose, { Document, Schema } from 'mongoose';
import { Permission } from '../constants/permissions';

export interface IAdminUser extends Document {
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role: 'admin' | 'staff';
  roleRef?: mongoose.Types.ObjectId;
  permissions: Permission[];
  preferredLanguage: 'ta' | 'en';
  isActive: boolean;
  lastLoginAt?: Date;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AdminUserSchema = new Schema<IAdminUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: { type: String, trim: true, default: '' },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      required: true,
      enum: ['admin', 'staff'],
      default: 'staff',
      index: true,
    },
    roleRef: { type: Schema.Types.ObjectId, ref: 'Role' },
    permissions: [{ type: String }],
    preferredLanguage: {
      type: String,
      enum: ['ta', 'en'],
      default: 'ta',
    },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'AdminUser' },
  },
  { timestamps: true }
);

export const AdminUser = mongoose.model<IAdminUser>('AdminUser', AdminUserSchema);
