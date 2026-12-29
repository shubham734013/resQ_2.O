import { Schema, model, Types } from 'mongoose';

export interface MedicalIdDocument {
  userId: Types.ObjectId;
  fullName: string;
  bloodGroup?: string;
  allergies: string[];
  medicalConditions: string[];
  currentMedications: string[];
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  selfReported: boolean;
  consentToShare: boolean;
  shareTokenHash?: string;
  shareExpiresAt?: Date;
  shareRevokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<MedicalIdDocument>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  bloodGroup: { type: String, maxlength: 10 },
  allergies: { type: [String], default: [] },
  medicalConditions: { type: [String], default: [] },
  currentMedications: { type: [String], default: [] },
  emergencyContactName: { type: String, maxlength: 120 },
  emergencyContactPhone: { type: String, maxlength: 30 },
  selfReported: { type: Boolean, default: true },
  consentToShare: { type: Boolean, default: false },
  shareTokenHash: { type: String, index: true },
  shareExpiresAt: Date,
  shareRevokedAt: Date,
}, { timestamps: true });

export const MedicalIdModel = model<MedicalIdDocument>('MedicalId', schema);
