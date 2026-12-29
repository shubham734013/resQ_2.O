import { Schema, model, Types } from 'mongoose';

export type ServiceZoneType = 'CITY' | 'DISTRICT' | 'HOSPITAL_COVERAGE' | 'CUSTOM';

export interface ServiceZoneDocument {
  name: string;
  code: string;
  city?: string;
  state?: string;
  zoneType: ServiceZoneType;
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
  isActive: boolean;
  assignedDispatcherIds: Types.ObjectId[];
  notes?: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const serviceZoneSchema = new Schema<ServiceZoneDocument>({
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  city: { type: String, trim: true, index: true },
  state: { type: String, trim: true },
  zoneType: { type: String, enum: ['CITY', 'DISTRICT', 'HOSPITAL_COVERAGE', 'CUSTOM'], default: 'CITY' },
  geometry: {
    type: { type: String, enum: ['Polygon'], required: true, default: 'Polygon' },
    coordinates: { type: [[[Number]]], required: true },
  },
  isActive: { type: Boolean, default: true, index: true },
  assignedDispatcherIds: { type: [{ type: Schema.Types.ObjectId, ref: 'User' }], default: [] },
  notes: { type: String, trim: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

serviceZoneSchema.index({ geometry: '2dsphere' });

export const ServiceZoneModel = model<ServiceZoneDocument>('ServiceZone', serviceZoneSchema);
