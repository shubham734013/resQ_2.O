import { Schema, model, Types } from 'mongoose';

export const INSPECTION_ITEM_KEYS = [
  'fuelAvailability',
  'tyresAndBrakes',
  'vehicleCondition',
  'lightsAndSiren',
  'communicationEquipment',
  'oxygenAvailability',
  'equipmentReadiness',
  'crewAvailability',
  'ambulanceCleanliness',
  'vehicleDocuments',
] as const;

export type InspectionItemKey = (typeof INSPECTION_ITEM_KEYS)[number];

export interface InspectionCheckItem {
  key: InspectionItemKey;
  label: string;
  passed: boolean;
  safetyCritical: boolean;
  notes?: string;
}

export interface VehicleInspectionDocument {
  driverId: Types.ObjectId;
  ambulanceId: Types.ObjectId;
  inspectionType: 'PRE_DUTY' | 'POST_TRIP' | 'PERIODIC';
  items: InspectionCheckItem[];
  overallPassed: boolean;
  safetyCriticalFailed: boolean;
  blocksDispatch: boolean;
  fuelLevelPercent?: number;
  odometerKm?: number;
  issueSummary?: string;
  photoUrls: string[];
  adminNotified: boolean;
  resolvedAt?: Date;
  resolvedBy?: Types.ObjectId;
  resolutionNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const itemSchema = new Schema<InspectionCheckItem>({
  key: { type: String, enum: INSPECTION_ITEM_KEYS, required: true },
  label: { type: String, required: true, maxlength: 120 },
  passed: { type: Boolean, required: true },
  safetyCritical: { type: Boolean, required: true, default: false },
  notes: { type: String, maxlength: 400 },
}, { _id: false });

const schema = new Schema<VehicleInspectionDocument>({
  driverId: { type: Schema.Types.ObjectId, ref: 'AmbulanceDriver', required: true, index: true },
  ambulanceId: { type: Schema.Types.ObjectId, ref: 'Ambulance', required: true, index: true },
  inspectionType: { type: String, enum: ['PRE_DUTY', 'POST_TRIP', 'PERIODIC'], default: 'PRE_DUTY', index: true },
  items: { type: [itemSchema], required: true },
  overallPassed: { type: Boolean, required: true, index: true },
  safetyCriticalFailed: { type: Boolean, required: true, default: false },
  blocksDispatch: { type: Boolean, required: true, default: false, index: true },
  fuelLevelPercent: { type: Number, min: 0, max: 100 },
  odometerKm: { type: Number, min: 0 },
  issueSummary: { type: String, maxlength: 1000 },
  photoUrls: { type: [String], default: [] },
  adminNotified: { type: Boolean, default: false },
  resolvedAt: Date,
  resolvedBy: { type: Schema.Types.ObjectId },
  resolutionNotes: { type: String, maxlength: 500 },
}, { timestamps: true });

schema.index({ ambulanceId: 1, createdAt: -1 });
schema.index({ driverId: 1, createdAt: -1 });

export const VehicleInspectionModel = model<VehicleInspectionDocument>('VehicleInspection', schema);
