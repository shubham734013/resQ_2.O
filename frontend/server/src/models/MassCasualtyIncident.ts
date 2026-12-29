import { Schema, model, Types } from 'mongoose';

export interface MassCasualtyIncidentDocument {
  hospitalId: Types.ObjectId;
  incidentCode: string;
  title: string;
  status: 'CONFIGURED' | 'ACTIVE' | 'CLOSED';
  mobilizedDepartments: string[];
  patientIdentifiers: string[];
  notes?: string;
  activatedAt?: Date;
  closedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<MassCasualtyIncidentDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  incidentCode: { type: String, required: true, unique: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  status: { type: String, enum: ['CONFIGURED', 'ACTIVE', 'CLOSED'], default: 'CONFIGURED', index: true },
  mobilizedDepartments: { type: [String], default: [] },
  patientIdentifiers: { type: [String], default: [] },
  notes: { type: String, maxlength: 1000 },
  activatedAt: Date,
  closedAt: Date,
}, { timestamps: true });

export const MassCasualtyIncidentModel = model<MassCasualtyIncidentDocument>('MassCasualtyIncident', schema);
