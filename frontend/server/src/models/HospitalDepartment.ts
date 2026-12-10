import { Schema, model, Types } from 'mongoose';

export interface HospitalDepartmentDocument {
  hospitalId: Types.ObjectId;
  code: string;
  name: string;
  operationalAvailability: 'AVAILABLE' | 'LIMITED' | 'UNAVAILABLE';
  receivingEmergency: boolean;
  staffOnDutyCount: number;
  bedCapacity: number;
  equipmentSummary?: string;
  contactPhone?: string;
  coordinatorName?: string;
  operatingHours?: string;
  lastVerifiedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<HospitalDepartmentDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  operationalAvailability: { type: String, enum: ['AVAILABLE', 'LIMITED', 'UNAVAILABLE'], default: 'AVAILABLE', index: true },
  receivingEmergency: { type: Boolean, default: true },
  staffOnDutyCount: { type: Number, min: 0, default: 0 },
  bedCapacity: { type: Number, min: 0, default: 0 },
  equipmentSummary: { type: String, maxlength: 300 },
  contactPhone: { type: String, maxlength: 30 },
  coordinatorName: { type: String, maxlength: 120 },
  operatingHours: { type: String, maxlength: 100 },
  lastVerifiedAt: { type: Date, default: Date.now },
}, { timestamps: true });

schema.index({ hospitalId: 1, code: 1 }, { unique: true });

export const HospitalDepartmentModel = model<HospitalDepartmentDocument>('HospitalDepartment', schema);
