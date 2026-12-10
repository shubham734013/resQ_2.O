import { Schema, model, Types } from 'mongoose';

export type FeatureFlagScope = 'GLOBAL' | 'ROLE' | 'REGION' | 'HOSPITAL';

export interface FeatureFlagHistoryEntry {
  enabled: boolean;
  changedBy?: Types.ObjectId;
  changedAt: Date;
  reason?: string;
}

export interface FeatureFlagDocument {
  key: string;
  name: string;
  description?: string;
  enabled: boolean;
  scope: FeatureFlagScope;
  targetRoles: string[];
  targetRegions: string[];
  targetHospitalIds: Types.ObjectId[];
  environment: 'ALL' | 'DEVELOPMENT' | 'PRODUCTION';
  updatedBy?: Types.ObjectId;
  history: FeatureFlagHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const featureFlagSchema = new Schema<FeatureFlagDocument>({
  key: { type: String, required: true, unique: true, trim: true, lowercase: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  enabled: { type: Boolean, required: true, default: false, index: true },
  scope: { type: String, enum: ['GLOBAL', 'ROLE', 'REGION', 'HOSPITAL'], default: 'GLOBAL' },
  targetRoles: { type: [String], default: [] },
  targetRegions: { type: [String], default: [] },
  targetHospitalIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Hospital' }], default: [] },
  environment: { type: String, enum: ['ALL', 'DEVELOPMENT', 'PRODUCTION'], default: 'ALL' },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  history: {
    type: [
      {
        enabled: { type: Boolean, required: true },
        changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
        reason: { type: String, trim: true },
      },
    ],
    default: [],
  },
}, { timestamps: true });

export const FeatureFlagModel = model<FeatureFlagDocument>('FeatureFlag', featureFlagSchema);
