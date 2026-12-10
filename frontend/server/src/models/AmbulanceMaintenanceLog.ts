import { Schema, model, Types } from 'mongoose';

export const AMBULANCE_LOG_TYPES = [
  'FUEL',
  'CLEANING',
  'RESTOCKING',
  'MAINTENANCE',
  'DEFECT',
  'EQUIPMENT',
] as const;

export type AmbulanceLogType = (typeof AMBULANCE_LOG_TYPES)[number];

export interface AmbulanceMaintenanceLogDocument {
  ambulanceId: Types.ObjectId;
  driverId?: Types.ObjectId;
  logType: AmbulanceLogType;
  title: string;
  details?: string;
  quantity?: number;
  unit?: string;
  costInr?: number;
  odometerKm?: number;
  fuelLevelPercent?: number;
  expiresAt?: Date;
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  resolved: boolean;
  resolvedAt?: Date;
  resolvedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<AmbulanceMaintenanceLogDocument>({
  ambulanceId: { type: Schema.Types.ObjectId, ref: 'Ambulance', required: true, index: true },
  driverId: { type: Schema.Types.ObjectId, ref: 'AmbulanceDriver', index: true },
  logType: { type: String, enum: AMBULANCE_LOG_TYPES, required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  details: { type: String, maxlength: 1000 },
  quantity: Number,
  unit: { type: String, maxlength: 40 },
  costInr: { type: Number, min: 0 },
  odometerKm: { type: Number, min: 0 },
  fuelLevelPercent: { type: Number, min: 0, max: 100 },
  expiresAt: Date,
  severity: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
  resolved: { type: Boolean, default: true, index: true },
  resolvedAt: Date,
  resolvedBy: { type: Schema.Types.ObjectId },
}, { timestamps: true });

schema.index({ ambulanceId: 1, logType: 1, createdAt: -1 });

export const AmbulanceMaintenanceLogModel = model<AmbulanceMaintenanceLogDocument>(
  'AmbulanceMaintenanceLog',
  schema,
);
