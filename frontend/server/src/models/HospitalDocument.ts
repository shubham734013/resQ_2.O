import { Schema, model, Types } from 'mongoose';

export interface HospitalDocumentRecord {
  hospitalId: Types.ObjectId;
  documentType: 'REGISTRATION' | 'CLINICAL_LICENSE' | 'ACCREDITATION' | 'EMERGENCY_DEPT_CERT' | 'OTHER';
  title: string;
  documentNumber: string;
  expiresAt?: Date;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<HospitalDocumentRecord>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  documentType: { type: String, enum: ['REGISTRATION', 'CLINICAL_LICENSE', 'ACCREDITATION', 'EMERGENCY_DEPT_CERT', 'OTHER'], required: true },
  title: { type: String, required: true, trim: true, maxlength: 140 },
  documentNumber: { type: String, required: true, trim: true, maxlength: 100 },
  expiresAt: Date,
  verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'REJECTED'], default: 'PENDING', index: true },
}, { timestamps: true });

export const HospitalDocumentModel = model<HospitalDocumentRecord>('HospitalDocument', schema);
