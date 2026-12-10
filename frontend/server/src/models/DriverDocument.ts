import { Schema, model, Types } from 'mongoose';
import { VERIFICATION_STATUSES, type VerificationStatus } from '../types/roles.js';

export const DRIVER_DOCUMENT_TYPES = [
  'DRIVING_LICENSE',
  'EMT_CERTIFICATE',
  'BLS_ACLS_TRAINING',
  'DEFENSIVE_DRIVING',
  'BACKGROUND_CHECK',
  'OTHER',
] as const;

export type DriverDocumentType = (typeof DRIVER_DOCUMENT_TYPES)[number];

export interface DriverDocumentRecord {
  driverId: Types.ObjectId;
  documentType: DriverDocumentType;
  title: string;
  documentNumber: string;
  issuedAt?: Date;
  expiresAt?: Date;
  verificationStatus: VerificationStatus;
  verifiedBy?: Types.ObjectId;
  verifiedAt?: Date;
  rejectionReason?: string;
  fileUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<DriverDocumentRecord>({
  driverId: { type: Schema.Types.ObjectId, ref: 'AmbulanceDriver', required: true, index: true },
  documentType: { type: String, enum: DRIVER_DOCUMENT_TYPES, required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 140 },
  documentNumber: { type: String, required: true, trim: true, maxlength: 100 },
  issuedAt: Date,
  expiresAt: { type: Date, index: true },
  verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: 'PENDING', index: true },
  verifiedBy: { type: Schema.Types.ObjectId },
  verifiedAt: Date,
  rejectionReason: { type: String, maxlength: 400 },
  fileUrl: { type: String, maxlength: 500 },
}, { timestamps: true });

schema.index({ driverId: 1, documentType: 1, createdAt: -1 });

export const DriverDocumentModel = model<DriverDocumentRecord>('DriverDocument', schema);
