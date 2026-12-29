import { Schema, model, Types } from 'mongoose';

export const DRIVER_INCIDENT_CATEGORIES = [
  'VEHICLE_BREAKDOWN',
  'ROAD_ACCIDENT',
  'SAFETY_THREAT',
  'BACKUP_AMBULANCE',
  'ADDITIONAL_CREW',
  'POLICE_ASSISTANCE',
] as const;
export type DriverIncidentCategory = (typeof DRIVER_INCIDENT_CATEGORIES)[number];

export const DRIVER_INCIDENT_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'ESCALATED', 'RESOLVED'] as const;
export type DriverIncidentStatus = (typeof DRIVER_INCIDENT_STATUSES)[number];

export interface DriverIncidentDocument {
  driverId: Types.ObjectId;
  ambulanceId?: Types.ObjectId;
  activeTripId?: Types.ObjectId;
  emergencyRequestId?: Types.ObjectId;
  category: DriverIncidentCategory;
  severity: 'HIGH' | 'CRITICAL';
  description?: string;
  latitude?: number;
  longitude?: number;
  locationFreshness: 'FRESH' | 'STALE' | 'UNAVAILABLE';
  status: DriverIncidentStatus;
  reassignmentRequested: boolean;
  reassignmentCompleted: boolean;
  acknowledgedAt?: Date;
  acknowledgedBy?: Types.ObjectId;
  escalatedAt?: Date;
  escalatedBy?: Types.ObjectId;
  escalationReason?: string;
  resolvedAt?: Date;
  resolvedBy?: Types.ObjectId;
  resolutionNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<DriverIncidentDocument>({
  driverId: { type: Schema.Types.ObjectId, ref: 'AmbulanceDriver', required: true, index: true },
  ambulanceId: { type: Schema.Types.ObjectId, ref: 'Ambulance', index: true },
  activeTripId: { type: Schema.Types.ObjectId, ref: 'Trip', index: true },
  emergencyRequestId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest', index: true },
  category: { type: String, enum: DRIVER_INCIDENT_CATEGORIES, required: true, index: true },
  severity: { type: String, enum: ['HIGH', 'CRITICAL'], default: 'CRITICAL' },
  description: { type: String, maxlength: 1000 },
  latitude: { type: Number, min: -90, max: 90 },
  longitude: { type: Number, min: -180, max: 180 },
  locationFreshness: { type: String, enum: ['FRESH', 'STALE', 'UNAVAILABLE'], default: 'UNAVAILABLE' },
  status: { type: String, enum: DRIVER_INCIDENT_STATUSES, default: 'OPEN', index: true },
  reassignmentRequested: { type: Boolean, default: false },
  reassignmentCompleted: { type: Boolean, default: false },
  acknowledgedAt: Date,
  acknowledgedBy: { type: Schema.Types.ObjectId },
  escalatedAt: Date,
  escalatedBy: { type: Schema.Types.ObjectId },
  escalationReason: { type: String, maxlength: 500 },
  resolvedAt: Date,
  resolvedBy: { type: Schema.Types.ObjectId },
  resolutionNotes: { type: String, maxlength: 500 },
}, { timestamps: true });

schema.index({ status: 1, createdAt: -1 });

export const DriverIncidentModel = model<DriverIncidentDocument>('DriverIncident', schema);
