import { Schema, model, Types } from 'mongoose';

export interface PlatformSettingsHistoryEntry {
  version: number;
  updatedBy?: Types.ObjectId;
  updatedAt: Date;
  reason?: string;
  changes: Record<string, unknown>;
}

export interface PlatformSettingsDocument {
  key: string;
  version: number;
  adminGovernanceLockToken?: string;
  adminGovernanceLockUntil?: Date;
  dispatchOfferExpirySeconds: number;
  dispatchMaxRetries: number;
  escalationThresholdMinutes: number;
  gpsFreshnessThresholdSeconds: number;
  hospitalCapacityFreshnessMinutes: number;
  sessionIdleTimeoutMinutes: number;
  requireMfaForAdmins: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  supportedLanguages: string[];
  vehicleClassifications: string[];
  hospitalCapabilityCategories: string[];
  auditRetentionDays: number;
  backupRetentionDays: number;
  notifications: {
    inAppEnabled: boolean;
    socketIoEnabled: boolean;
    brevoEmailEnabled: boolean;
    smsEnabled: boolean;
    whatsappEnabled: boolean;
  };
  updatedBy?: Types.ObjectId;
  history: PlatformSettingsHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const historyEntrySchema = new Schema<PlatformSettingsHistoryEntry>({
  version: { type: Number, required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  updatedAt: { type: Date, default: Date.now },
  reason: { type: String, trim: true },
  changes: { type: Schema.Types.Mixed, default: {} },
}, { _id: false });

const platformSettingsSchema = new Schema<PlatformSettingsDocument>({
  key: { type: String, required: true, unique: true, default: 'GLOBAL' },
  version: { type: Number, required: true, default: 1 },
  adminGovernanceLockToken: { type: String, select: false },
  adminGovernanceLockUntil: { type: Date, select: false },
  dispatchOfferExpirySeconds: { type: Number, required: true, default: 45, min: 15, max: 300 },
  dispatchMaxRetries: { type: Number, required: true, default: 5, min: 1, max: 15 },
  escalationThresholdMinutes: { type: Number, required: true, default: 5, min: 1, max: 60 },
  gpsFreshnessThresholdSeconds: { type: Number, required: true, default: 120, min: 15, max: 900 },
  hospitalCapacityFreshnessMinutes: { type: Number, required: true, default: 30, min: 5, max: 240 },
  sessionIdleTimeoutMinutes: { type: Number, required: true, default: 60, min: 10, max: 1440 },
  requireMfaForAdmins: { type: Boolean, required: true, default: true },
  maintenanceMode: { type: Boolean, required: true, default: false },
  maintenanceMessage: { type: String, trim: true, maxlength: 300 },
  supportedLanguages: { type: [String], default: ['en', 'hi'] },
  vehicleClassifications: { type: [String], default: ['BLS', 'ALS', 'ICU', 'NEONATAL', 'AIR'] },
  hospitalCapabilityCategories: {
    type: [String],
    default: ['TRAUMA', 'CARDIAC', 'STROKE', 'BURN', 'PEDIATRIC', 'MATERNITY', 'GENERAL'],
  },
  auditRetentionDays: { type: Number, required: true, default: 365, min: 30, max: 3650 },
  backupRetentionDays: { type: Number, required: true, default: 30, min: 7, max: 365 },
  notifications: {
    inAppEnabled: { type: Boolean, default: true },
    socketIoEnabled: { type: Boolean, default: true },
    brevoEmailEnabled: { type: Boolean, default: true },
    smsEnabled: { type: Boolean, default: false },
    whatsappEnabled: { type: Boolean, default: false },
  },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  history: { type: [historyEntrySchema], default: [] },
}, { timestamps: true });

export const PlatformSettingsModel = model<PlatformSettingsDocument>('PlatformSettings', platformSettingsSchema);
