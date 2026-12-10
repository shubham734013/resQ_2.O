import { Schema, model, Types } from 'mongoose';
import { ACCOUNT_STATUSES, ROLES, type AccountStatus, type Role } from '../types/roles.js';
import { ADMIN_PROFILE_ROLES, type AdminProfileRole } from '../constants/adminRbac.js';

export type AuthProvider = 'LOCAL' | 'GOOGLE' | 'MICROSOFT';
export interface AdminProfileMetadata {
  adminRole: AdminProfileRole;
  permissions: string[];
  assignedRegions: string[];
  department?: string;
  invitedBy?: Types.ObjectId;
  invitedAt?: Date;
}
export interface UserDocument {
  name: string; email: string; phone?: string; passwordHash?: string; authProvider: AuthProvider; providerSubject?: string; role: Role;
  address?: string; city?: string; state?: string; country?: string; latitude?: number; longitude?: number;
  savedFacilityIds: Types.ObjectId[];
  accountStatus: AccountStatus;
  emailVerified: boolean; phoneVerified: boolean;
  consentGivenAt?: Date;
  privacyNoticeVersion?: string;
  consentWithdrawnAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  mfaEnabled?: boolean;
  mfaSecret?: string;
  mfaPendingSecret?: string;
  mfaRecoveryCodeHashes?: string[];
  mfaPendingRecoveryCodeHashes?: string[];
  mfaLastUsedWindow?: number;
  adminProfile?: AdminProfileMetadata;
  lastLoginAt?: Date;
  lastLoginIp?: string;
  failedLoginAttempts?: number;
  lockedUntil?: Date;
  preferences?: {
    language: 'en' | 'hi';
    textSize: 'normal' | 'large' | 'xlarge';
    highContrast: boolean;
    reducedMotion: boolean;
    simplifiedMode: boolean;
    locationSharingEnabled: boolean;
    medicalSharingEnabled: boolean;
    smsAlertsEnabled: boolean;
    pushAlertsEnabled: boolean;
  };
  createdAt: Date; updatedAt: Date;
}
const userSchema = new Schema<UserDocument>({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, trim: true },
  passwordHash: { type: String, select: false },
  authProvider: { type: String, enum: ['LOCAL','GOOGLE','MICROSOFT'], default: 'LOCAL', index: true },
  providerSubject: { type: String },
  role: { type: String, enum: ROLES, default: 'USER', index: true },
  address: String, city: String, state: String, country: String, latitude: Number, longitude: Number,
  savedFacilityIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Hospital' }], default: [] },
  accountStatus: { type: String, enum: ACCOUNT_STATUSES, default: 'PENDING', index: true },
  emailVerified: { type: Boolean, default: false },
  phoneVerified: { type: Boolean, default: false },
  consentGivenAt: { type: Date },
  privacyNoticeVersion: { type: String, maxlength: 40 },
  consentWithdrawnAt: { type: Date },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
  mfaEnabled: { type: Boolean, default: false },
  mfaSecret: { type: String, select: false },
  mfaPendingSecret: { type: String, select: false },
  mfaRecoveryCodeHashes: { type: [String], select: false, default: undefined },
  mfaPendingRecoveryCodeHashes: { type: [String], select: false, default: undefined },
  mfaLastUsedWindow: { type: Number, select: false },
  adminProfile: {
    adminRole: { type: String, enum: ADMIN_PROFILE_ROLES, default: 'SUPER_ADMIN' },
    permissions: { type: [String], default: [] },
    assignedRegions: { type: [String], default: [] },
    department: { type: String, trim: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    invitedAt: { type: Date },
  },
  lastLoginAt: { type: Date },
  lastLoginIp: { type: String, trim: true },
  failedLoginAttempts: { type: Number, default: 0 },
  lockedUntil: { type: Date },
  preferences: {
    language: { type: String, enum: ['en', 'hi'], default: 'en' },
    textSize: { type: String, enum: ['normal', 'large', 'xlarge'], default: 'normal' },
    highContrast: { type: Boolean, default: false },
    reducedMotion: { type: Boolean, default: false },
    simplifiedMode: { type: Boolean, default: false },
    locationSharingEnabled: { type: Boolean, default: false },
    medicalSharingEnabled: { type: Boolean, default: false },
    smsAlertsEnabled: { type: Boolean, default: false },
    pushAlertsEnabled: { type: Boolean, default: false },
  },
}, { timestamps: true });
userSchema.index({ authProvider: 1, providerSubject: 1 }, { unique: true, partialFilterExpression: { providerSubject: { $type: 'string' } } });
userSchema.index({ latitude: 1, longitude: 1 });
userSchema.index({ savedFacilityIds: 1 });
export const UserModel = model<UserDocument>('User', userSchema, 'User_Data');
