import { Schema, model, Types } from 'mongoose';
import { ACCOUNT_STATUSES, VERIFICATION_STATUSES, type AccountStatus, type VerificationStatus } from '../types/roles.js';

export const HOSPITAL_EMERGENCY_AVAILABILITY = ['AVAILABLE', 'LIMITED', 'UNAVAILABLE', 'UNKNOWN'] as const;
export type HospitalEmergencyAvailability = (typeof HOSPITAL_EMERGENCY_AVAILABILITY)[number];

export interface HospitalLocation { type: 'Point'; coordinates: [number, number]; }

export interface HospitalDocument {
  name: string;
  registrationNumber: string;
  email: string;
  phone: string;
  passwordHash: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  location?: HospitalLocation;
  hospitalType: string;
  services: string[];
  capabilities: string[];
  resourceSummary: Record<string, number>;
  emergencyAvailability: HospitalEmergencyAvailability;
  publicContactInformation?: string;
  operationalDescription?: string;
  verificationStatus: VerificationStatus;
  accountStatus: AccountStatus;
  organizationId?: Types.ObjectId;
  emergencyEntranceLabel?: string;
  settings?: {
    audioAlerts: boolean;
    traumaPreAlertNotification: boolean;
    autoAcknowledgeNotification: boolean;
    capacityThresholdPercent: number;
    escalationMinutes: number;
    language: 'en' | 'hi';
    highContrast: boolean;
    theme: 'dark' | 'light';
  };
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const hospitalSchema = new Schema<HospitalDocument>({
  name: { type: String, required: true, trim: true },
  registrationNumber: { type: String, required: true, unique: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  address: String,
  city: String,
  state: String,
  country: String,
  latitude: Number,
  longitude: Number,
  location: {
    type: { type: String, enum: ['Point'], required: false },
    coordinates: { type: [Number], required: false },
  },
  hospitalType: { type: String, required: true },
  services: { type: [String], default: [] },
  capabilities: { type: [String], default: [] },
  resourceSummary: { type: Map, of: Number, default: {} },
  emergencyAvailability: { type: String, enum: HOSPITAL_EMERGENCY_AVAILABILITY, default: 'AVAILABLE', index: true },
  publicContactInformation: { type: String, trim: true },
  operationalDescription: { type: String, trim: true },
  verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: 'PENDING', index: true },
  accountStatus: { type: String, enum: ACCOUNT_STATUSES, default: 'PENDING', index: true },
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: false, index: true },
  emergencyEntranceLabel: { type: String, trim: true, maxlength: 160 },
  settings: {
    audioAlerts: { type: Boolean, default: true },
    traumaPreAlertNotification: { type: Boolean, default: true },
    autoAcknowledgeNotification: { type: Boolean, default: false },
    capacityThresholdPercent: { type: Number, min: 10, max: 100, default: 90 },
    escalationMinutes: { type: Number, min: 1, max: 60, default: 5 },
    language: { type: String, enum: ['en', 'hi'], default: 'en' },
    highContrast: { type: Boolean, default: false },
    theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
  },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
}, { timestamps: true });

hospitalSchema.pre('save', function () {
  if (typeof this.latitude === 'number' && typeof this.longitude === 'number' && (!this.location || !this.location.coordinates || this.location.coordinates.length !== 2)) {
    this.location = { type: 'Point', coordinates: [this.longitude, this.latitude] };
  } else if (this.location?.coordinates && this.location.coordinates.length === 2 && (this.latitude === undefined || this.longitude === undefined)) {
    this.longitude = this.location.coordinates[0];
    this.latitude = this.location.coordinates[1];
  }
});

hospitalSchema.index({ location: '2dsphere' });
hospitalSchema.index({ latitude: 1, longitude: 1 });
hospitalSchema.index({ accountStatus: 1, verificationStatus: 1, emergencyAvailability: 1 });
hospitalSchema.index({ accountStatus: 1, verificationStatus: 1, city: 1 });

export const HospitalModel = model<HospitalDocument>('Hospital', hospitalSchema, 'Hospitals_data');
