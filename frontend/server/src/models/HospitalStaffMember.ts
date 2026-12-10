import { Schema, model, Types } from 'mongoose';

export const HOSPITAL_STAFF_ROLES = [
  'HOSPITAL_ADMIN',
  'EMERGENCY_COORDINATOR',
  'DOCTOR',
  'TRIAGE_NURSE',
  'BED_MANAGER',
  'RECEPTIONIST',
  'AMBULANCE_COORDINATOR',
  'RESOURCE_MANAGER',
  'ANALYST',
] as const;

export interface HospitalStaffMemberDocument {
  hospitalId: Types.ObjectId;
  name: string;
  email: string;
  staffRole: (typeof HOSPITAL_STAFF_ROLES)[number];
  passwordHash?: string;
  invitationTokenHash?: string;
  invitationExpiresAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  mfaEnabled: boolean;
  mfaSecretEncrypted?: string;
  mfaPendingSecretEncrypted?: string;
  mfaPendingExpiresAt?: Date;
  mfaRecoveryCodeHashes: string[];
  mfaPendingRecoveryCodeHashes: string[];
  mfaLastUsedWindow?: number;
  mfaLoginChallengeHash?: string;
  mfaLoginChallengeExpiresAt?: Date;
  departmentId?: Types.ObjectId;
  permissions: string[];
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED';
  onDuty: boolean;
  lastShiftStartedAt?: Date;
  lastShiftEndedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<HospitalStaffMemberDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
  staffRole: { type: String, enum: HOSPITAL_STAFF_ROLES, required: true, index: true },
  passwordHash: { type: String, select: false },
  invitationTokenHash: { type: String, select: false },
  invitationExpiresAt: { type: Date, select: false },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
  mfaEnabled: { type: Boolean, default: false, index: true },
  mfaSecretEncrypted: { type: String, select: false },
  mfaPendingSecretEncrypted: { type: String, select: false },
  mfaPendingExpiresAt: { type: Date, select: false },
  mfaRecoveryCodeHashes: { type: [String], default: [], select: false },
  mfaPendingRecoveryCodeHashes: { type: [String], default: [], select: false },
  mfaLastUsedWindow: { type: Number, select: false },
  mfaLoginChallengeHash: { type: String, select: false },
  mfaLoginChallengeExpiresAt: { type: Date, select: false },
  departmentId: { type: Schema.Types.ObjectId, ref: 'HospitalDepartment' },
  permissions: { type: [String], default: [] },
  status: { type: String, enum: ['INVITED', 'ACTIVE', 'SUSPENDED'], default: 'INVITED', index: true },
  onDuty: { type: Boolean, default: false },
  lastShiftStartedAt: Date,
  lastShiftEndedAt: Date,
}, { timestamps: true });

schema.index({ hospitalId: 1, email: 1 }, { unique: true });

export const HospitalStaffMemberModel = model<HospitalStaffMemberDocument>('HospitalStaffMember', schema);
