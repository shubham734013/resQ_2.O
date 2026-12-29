import { Schema, model, Types } from 'mongoose';
import { DRIVER_AVAILABILITY_STATUSES, type DriverAvailabilityStatus } from '../types/ambulance.js';

export interface DriverBreakEntry {
  startedAt: Date;
  endedAt?: Date;
  reason?: string;
}

export interface DriverAvailabilityHistoryEntry {
  status: DriverAvailabilityStatus;
  changedAt: Date;
  reason?: string;
}

export interface DriverShiftDocument {
  driverId: Types.ObjectId;
  ambulanceId?: Types.ObjectId;
  startedAt: Date;
  endedAt?: Date;
  durationSeconds?: number;
  status: 'ACTIVE' | 'COMPLETED';
  breaks: DriverBreakEntry[];
  availabilityHistory: DriverAvailabilityHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const breakSchema = new Schema<DriverBreakEntry>({
  startedAt: { type: Date, required: true },
  endedAt: Date,
  reason: { type: String, maxlength: 200 },
}, { _id: false });

const historySchema = new Schema<DriverAvailabilityHistoryEntry>({
  status: { type: String, enum: DRIVER_AVAILABILITY_STATUSES, required: true },
  changedAt: { type: Date, required: true },
  reason: { type: String, maxlength: 200 },
}, { _id: false });

const schema = new Schema<DriverShiftDocument>({
  driverId: { type: Schema.Types.ObjectId, ref: 'AmbulanceDriver', required: true, index: true },
  ambulanceId: { type: Schema.Types.ObjectId, ref: 'Ambulance', index: true },
  startedAt: { type: Date, required: true, index: true },
  endedAt: Date,
  durationSeconds: { type: Number, min: 0 },
  status: { type: String, enum: ['ACTIVE', 'COMPLETED'], default: 'ACTIVE', index: true },
  breaks: { type: [breakSchema], default: [] },
  availabilityHistory: { type: [historySchema], default: [] },
}, { timestamps: true });

schema.index({ driverId: 1, status: 1, startedAt: -1 });

export const DriverShiftModel = model<DriverShiftDocument>('DriverShift', schema);
