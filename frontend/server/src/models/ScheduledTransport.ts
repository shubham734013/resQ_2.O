import { Schema, model, Types } from 'mongoose';

export const SCHEDULED_TRANSPORT_STATUSES = ['SCHEDULED', 'CONFIRMED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED'] as const;
export type ScheduledTransportStatus = (typeof SCHEDULED_TRANSPORT_STATUSES)[number];

export interface ScheduledTransportDocument {
  userId: Types.ObjectId;
  familyProfileId?: Types.ObjectId;
  patientName: string;
  patientPhone?: string;
  pickupAddress: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
  destinationHospitalId?: Types.ObjectId;
  destinationAddress: string;
  scheduledFor: Date;
  ambulanceType: 'BLS' | 'ALS' | 'WHEELCHAIR_VAN';
  accessibilityNeeds?: string;
  equipmentNeeds?: string;
  status: ScheduledTransportStatus;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ScheduledTransportDocument>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  familyProfileId: { type: Schema.Types.ObjectId, ref: 'FamilyProfile' },
  patientName: { type: String, required: true, trim: true, maxlength: 120 },
  patientPhone: { type: String, maxlength: 30 },
  pickupAddress: { type: String, required: true, trim: true, maxlength: 300 },
  pickupLatitude: Number,
  pickupLongitude: Number,
  destinationHospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital' },
  destinationAddress: { type: String, required: true, trim: true, maxlength: 300 },
  scheduledFor: { type: Date, required: true, index: true },
  ambulanceType: { type: String, enum: ['BLS', 'ALS', 'WHEELCHAIR_VAN'], default: 'BLS' },
  accessibilityNeeds: { type: String, maxlength: 300 },
  equipmentNeeds: { type: String, maxlength: 300 },
  status: { type: String, enum: SCHEDULED_TRANSPORT_STATUSES, default: 'SCHEDULED', index: true },
  cancellationReason: { type: String, maxlength: 300 },
}, { timestamps: true });

schema.index({ userId: 1, scheduledFor: 1 });

export const ScheduledTransportModel = model<ScheduledTransportDocument>('ScheduledTransport', schema);
