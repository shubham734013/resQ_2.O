import { Schema, model, Types } from 'mongoose';

export interface HospitalDiversionDocument {
  hospitalId: Types.ObjectId;
  emergencyRequestId: Types.ObjectId;
  reason: string;
  unavailableDepartment?: string;
  unavailableResource?: string;
  proposedTargetHospitalId?: Types.ObjectId;
  status: 'REQUESTED' | 'DISPATCH_NOTIFIED' | 'TARGET_ACKNOWLEDGED' | 'CONFIRMED' | 'CANCELLED';
  requestedById: Types.ObjectId;
  targetAcknowledgedAt?: Date;
  confirmedAt?: Date;
  history: Array<{ status: string; changedAt: Date; actorId?: Types.ObjectId; notes?: string }>;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<HospitalDiversionDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  emergencyRequestId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest', required: true, index: true },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  unavailableDepartment: { type: String, maxlength: 120 },
  unavailableResource: { type: String, maxlength: 120 },
  proposedTargetHospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital' },
  status: { type: String, enum: ['REQUESTED', 'DISPATCH_NOTIFIED', 'TARGET_ACKNOWLEDGED', 'CONFIRMED', 'CANCELLED'], default: 'REQUESTED', index: true },
  requestedById: { type: Schema.Types.ObjectId, required: true },
  targetAcknowledgedAt: Date,
  confirmedAt: Date,
  history: {
    type: [{ status: String, changedAt: Date, actorId: Schema.Types.ObjectId, notes: String }],
    default: [],
  },
}, { timestamps: true });

export const HospitalDiversionModel = model<HospitalDiversionDocument>('HospitalDiversion', schema);
