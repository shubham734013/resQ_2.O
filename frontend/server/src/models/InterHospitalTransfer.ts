import { Schema, model, Types } from 'mongoose';

export const TRANSFER_STATUSES = ['REQUESTED', 'RECEIVING_ACKNOWLEDGED', 'AMBULANCE_ASSIGNED', 'IN_TRANSIT', 'ARRIVED', 'HANDOVER_CONFIRMED', 'REJECTED', 'CANCELLED'] as const;

export interface InterHospitalTransferDocument {
  sendingHospitalId: Types.ObjectId;
  receivingHospitalId: Types.ObjectId;
  emergencyRequestId?: Types.ObjectId;
  patientName: string;
  patientIdentityUnknown: boolean;
  reason: string;
  requiredCapabilities: string[];
  ambulanceId?: Types.ObjectId;
  status: (typeof TRANSFER_STATUSES)[number];
  rejectionReason?: string;
  acknowledgedAt?: Date;
  arrivedAt?: Date;
  handoverConfirmedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<InterHospitalTransferDocument>({
  sendingHospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  receivingHospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  emergencyRequestId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest' },
  patientName: { type: String, required: true, trim: true, maxlength: 120 },
  patientIdentityUnknown: { type: Boolean, default: false },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  requiredCapabilities: { type: [String], default: [] },
  ambulanceId: { type: Schema.Types.ObjectId, ref: 'Ambulance' },
  status: { type: String, enum: TRANSFER_STATUSES, default: 'REQUESTED', index: true },
  rejectionReason: { type: String, maxlength: 300 },
  acknowledgedAt: Date,
  arrivedAt: Date,
  handoverConfirmedAt: Date,
}, { timestamps: true });

schema.index({ sendingHospitalId: 1, createdAt: -1 });
schema.index({ receivingHospitalId: 1, status: 1, createdAt: -1 });

export const InterHospitalTransferModel = model<InterHospitalTransferDocument>('InterHospitalTransfer', schema);
