import { Schema, model, Types } from 'mongoose';

export interface EmergencyContactDocument {
  userId: Types.ObjectId;
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  isPrimary: boolean;
  notifyOnSos: boolean;
  shareLiveTracking: boolean;
  verified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<EmergencyContactDocument>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  email: { type: String, trim: true, lowercase: true, maxlength: 160 },
  relationship: { type: String, required: true, trim: true, maxlength: 60 },
  isPrimary: { type: Boolean, default: false },
  notifyOnSos: { type: Boolean, default: true },
  shareLiveTracking: { type: Boolean, default: true },
  verified: { type: Boolean, default: false },
}, { timestamps: true });

schema.index({ userId: 1, isPrimary: -1 });

export const EmergencyContactModel = model<EmergencyContactDocument>('EmergencyContact', schema);
