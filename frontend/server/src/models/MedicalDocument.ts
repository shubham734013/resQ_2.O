import { Schema, model, Types } from 'mongoose';

export const MEDICAL_DOC_CATEGORIES = ['PRESCRIPTION', 'MEDICAL_REPORT', 'DISCHARGE_SUMMARY', 'LAB_REPORT', 'OTHER'] as const;
export type MedicalDocCategory = (typeof MEDICAL_DOC_CATEGORIES)[number];

export interface MedicalDocumentRecord {
  userId: Types.ObjectId;
  familyProfileId?: Types.ObjectId;
  category: MedicalDocCategory;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  contentBase64: string;
  consentToShareWithHospital: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<MedicalDocumentRecord>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  familyProfileId: { type: Schema.Types.ObjectId, ref: 'FamilyProfile' },
  category: { type: String, enum: MEDICAL_DOC_CATEGORIES, default: 'OTHER', index: true },
  title: { type: String, required: true, trim: true, maxlength: 140 },
  fileName: { type: String, required: true, trim: true, maxlength: 180 },
  mimeType: { type: String, required: true, maxlength: 100 },
  sizeBytes: { type: Number, required: true, min: 1, max: 2_000_000 },
  contentBase64: { type: String, required: true, select: false },
  consentToShareWithHospital: { type: Boolean, default: false },
  notes: { type: String, maxlength: 500 },
}, { timestamps: true });

schema.index({ userId: 1, createdAt: -1 });

export const MedicalDocumentModel = model<MedicalDocumentRecord>('MedicalDocument', schema);
