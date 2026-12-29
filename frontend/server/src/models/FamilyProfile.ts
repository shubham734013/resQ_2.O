import { Schema, model, Types } from 'mongoose';

export interface FamilyProfileDocument {
  userId: Types.ObjectId;
  name: string;
  relationship: string;
  age?: number;
  dateOfBirth?: string;
  bloodGroup?: string;
  allergies: string[];
  medicalConditions: string[];
  currentMedications: string[];
  accessibilityNeeds?: string;
  preferredHospitalId?: Types.ObjectId;
  emergencyContactPhone?: string;
  isSelfReported: boolean;
  isVerifiedRecord: boolean;
  consentToShareInEmergency: boolean;
  guardianConsentConfirmed?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<FamilyProfileDocument>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  relationship: { type: String, required: true, trim: true, maxlength: 60 },
  age: { type: Number, min: 0, max: 120 },
  dateOfBirth: { type: String, maxlength: 20 },
  bloodGroup: { type: String, maxlength: 10 },
  allergies: { type: [String], default: [] },
  medicalConditions: { type: [String], default: [] },
  currentMedications: { type: [String], default: [] },
  accessibilityNeeds: { type: String, maxlength: 300 },
  preferredHospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital' },
  emergencyContactPhone: { type: String, maxlength: 30 },
  isSelfReported: { type: Boolean, default: true },
  isVerifiedRecord: { type: Boolean, default: false },
  consentToShareInEmergency: { type: Boolean, default: false },
  guardianConsentConfirmed: { type: Boolean, default: false },
}, { timestamps: true });

export const FamilyProfileModel = model<FamilyProfileDocument>('FamilyProfile', schema);
