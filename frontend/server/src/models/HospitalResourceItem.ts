import { Schema, model, Types } from 'mongoose';

export const RESOURCE_TYPES = ['VENTILATOR', 'OXYGEN', 'PATIENT_MONITOR', 'EMERGENCY_EQUIPMENT', 'DIAGNOSTIC', 'OPERATION_THEATRE', 'STRETCHER', 'AMBULANCE', 'OTHER'] as const;
export const RESOURCE_STATUSES = ['AVAILABLE', 'RESERVED', 'IN_USE', 'MAINTENANCE', 'UNAVAILABLE'] as const;

export interface HospitalResourceItemDocument {
  hospitalId: Types.ObjectId;
  resourceType: (typeof RESOURCE_TYPES)[number];
  name: string;
  totalUnits: number;
  availableUnits: number;
  reservedUnits: number;
  inUseUnits: number;
  maintenanceUnits: number;
  minimumThreshold: number;
  status: (typeof RESOURCE_STATUSES)[number];
  lastVerifiedAt: Date;
  history: Array<{ action: string; changedAt: Date; actorId?: Types.ObjectId; notes?: string }>;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<HospitalResourceItemDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  resourceType: { type: String, enum: RESOURCE_TYPES, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  totalUnits: { type: Number, required: true, min: 0 },
  availableUnits: { type: Number, required: true, min: 0 },
  reservedUnits: { type: Number, default: 0, min: 0 },
  inUseUnits: { type: Number, default: 0, min: 0 },
  maintenanceUnits: { type: Number, default: 0, min: 0 },
  minimumThreshold: { type: Number, default: 1, min: 0 },
  status: { type: String, enum: RESOURCE_STATUSES, default: 'AVAILABLE' },
  lastVerifiedAt: { type: Date, default: Date.now },
  history: {
    type: [{ action: String, changedAt: Date, actorId: Schema.Types.ObjectId, notes: String }],
    default: [],
  },
}, { timestamps: true });

schema.index({ hospitalId: 1, resourceType: 1, name: 1 });

export const HospitalResourceItemModel = model<HospitalResourceItemDocument>('HospitalResourceItem', schema);
