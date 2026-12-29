import { randomUUID } from 'node:crypto';
import { Schema, model, Types } from 'mongoose';

export const BED_TYPES = [
  'EMERGENCY',
  'ICU',
  'GENERAL_WARD',
  'PRIVATE',
  'PRIVATE_ROOM',
  'SEMI_PRIVATE_ROOM',
  'ISOLATION',
  'PEDIATRIC',
  'NICU',
  'PICU',
  'HDU',
  'RECOVERY',
  'OXYGEN_SUPPORTED',
  'CUSTOM',
] as const;

export const BED_STATUSES = [
  'AVAILABLE',
  'RESERVED',
  'OCCUPIED',
  'CLEANING',
  'MAINTENANCE',
  'UNAVAILABLE',
] as const;

export const BED_QR_STATUSES = ['ACTIVE', 'REVOKED'] as const;

export type BedType = (typeof BED_TYPES)[number];
export type BedStatus = (typeof BED_STATUSES)[number];
export type BedQrStatus = (typeof BED_QR_STATUSES)[number];

export interface HospitalBedHistoryEntry {
  status: BedStatus;
  previousStatus?: BedStatus;
  action?: string;
  changedAt: Date;
  actorId?: Types.ObjectId;
  reason?: string;
  emergencyRequestId?: Types.ObjectId;
  patientLabel?: string;
}

export interface HospitalBedQrHistoryEntry {
  qrToken: string;
  version: number;
  action: 'GENERATED' | 'REGENERATED' | 'REVOKED';
  changedAt: Date;
  actorId?: Types.ObjectId;
  reason?: string;
}

export interface HospitalBedIdentificationHistoryEntry {
  bedCode: string;
  displayName?: string;
  changedAt: Date;
  actorId?: Types.ObjectId;
  reason?: string;
}

export interface HospitalBedDocument {
  hospitalId: Types.ObjectId;
  departmentId?: Types.ObjectId;
  departmentName?: string;
  bedUid: string;
  bedCode: string;
  displayName?: string;
  bedType: BedType;
  customCategory?: string;
  building?: string;
  floor?: string;
  ward?: string;
  roomNumber?: string;
  status: BedStatus;
  oxygenSupport: boolean;
  ventilatorCompatible: boolean;
  equipment: string[];
  accessibilityFeatures: string[];
  notes?: string;
  qrToken: string;
  qrStatus: BedQrStatus;
  qrVersion: number;
  qrGeneratedAt: Date;
  qrHistory: HospitalBedQrHistoryEntry[];
  identificationHistory: HospitalBedIdentificationHistoryEntry[];
  reservedByEmergencyId?: Types.ObjectId;
  reservationExpiresAt?: Date;
  allocatedEmergencyId?: Types.ObjectId;
  allocatedPatientLabel?: string;
  allocatedTemporaryPatientId?: string;
  allocatedAt?: Date;
  lastCleanedAt?: Date;
  lastVerifiedAt: Date;
  isRetired: boolean;
  retiredAt?: Date;
  retiredBy?: Types.ObjectId;
  retirementReason?: string;
  history: HospitalBedHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<HospitalBedDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  departmentId: { type: Schema.Types.ObjectId, ref: 'HospitalDepartment', index: true },
  departmentName: { type: String, trim: true, maxlength: 120 },
  bedUid: { type: String, required: true, immutable: true, default: () => `bed_${randomUUID()}` },
  bedCode: { type: String, required: true, trim: true, maxlength: 60 },
  displayName: { type: String, trim: true, maxlength: 120 },
  bedType: { type: String, enum: BED_TYPES, required: true, index: true },
  customCategory: { type: String, trim: true, maxlength: 80 },
  building: { type: String, trim: true, maxlength: 80 },
  floor: { type: String, trim: true, maxlength: 40 },
  ward: { type: String, trim: true, maxlength: 80 },
  roomNumber: { type: String, trim: true, maxlength: 40 },
  status: { type: String, enum: BED_STATUSES, default: 'AVAILABLE', index: true },
  oxygenSupport: { type: Boolean, default: false },
  ventilatorCompatible: { type: Boolean, default: false },
  equipment: { type: [String], default: [] },
  accessibilityFeatures: { type: [String], default: [] },
  notes: { type: String, trim: true, maxlength: 500 },
  qrToken: { type: String, required: true, trim: true, maxlength: 120 },
  qrStatus: { type: String, enum: BED_QR_STATUSES, default: 'ACTIVE' },
  qrVersion: { type: Number, default: 1, min: 1 },
  qrGeneratedAt: { type: Date, default: Date.now },
  qrHistory: {
    type: [{
      qrToken: { type: String, required: true },
      version: { type: Number, required: true },
      action: { type: String, enum: ['GENERATED', 'REGENERATED', 'REVOKED'], required: true },
      changedAt: { type: Date, required: true },
      actorId: Schema.Types.ObjectId,
      reason: String,
    }],
    default: [],
  },
  identificationHistory: {
    type: [{
      bedCode: { type: String, required: true },
      displayName: String,
      changedAt: { type: Date, required: true },
      actorId: Schema.Types.ObjectId,
      reason: String,
    }],
    default: [],
  },
  reservedByEmergencyId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest' },
  reservationExpiresAt: { type: Date, index: true },
  allocatedEmergencyId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest' },
  allocatedPatientLabel: { type: String, maxlength: 120 },
  allocatedTemporaryPatientId: { type: String, maxlength: 60 },
  allocatedAt: Date,
  lastCleanedAt: Date,
  lastVerifiedAt: { type: Date, default: Date.now },
  isRetired: { type: Boolean, default: false, index: true },
  retiredAt: Date,
  retiredBy: Schema.Types.ObjectId,
  retirementReason: { type: String, maxlength: 300 },
  history: {
    type: [{
      status: { type: String, enum: BED_STATUSES, required: true },
      previousStatus: { type: String, enum: BED_STATUSES },
      action: String,
      changedAt: { type: Date, required: true },
      actorId: Schema.Types.ObjectId,
      reason: String,
      emergencyRequestId: Schema.Types.ObjectId,
      patientLabel: String,
    }],
    default: [],
  },
}, { timestamps: true });

schema.index({ hospitalId: 1, bedCode: 1 }, { unique: true });
schema.index({ bedUid: 1 }, { unique: true });
schema.index({ qrToken: 1 }, { unique: true });
schema.index({ hospitalId: 1, isRetired: 1, status: 1, bedType: 1 });
schema.index({ hospitalId: 1, isRetired: 1, departmentId: 1 });

export const HospitalBedModel = model<HospitalBedDocument>('HospitalBed', schema);

export interface HospitalBedCounterDocument {
  hospitalId: Types.ObjectId;
  categoryKey: string;
  seq: number;
}

const counterSchema = new Schema<HospitalBedCounterDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true },
  categoryKey: { type: String, required: true, trim: true, uppercase: true },
  seq: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

counterSchema.index({ hospitalId: 1, categoryKey: 1 }, { unique: true });

export const HospitalBedCounterModel = model<HospitalBedCounterDocument>('HospitalBedCounter', counterSchema);
