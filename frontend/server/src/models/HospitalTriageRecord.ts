import { Schema, model, Types } from 'mongoose';

export const CLINICAL_URGENCY_LEVELS = ['RED_IMMEDIATE', 'ORANGE_VERY_URGENT', 'YELLOW_URGENT', 'GREEN_STANDARD', 'BLUE_NON_URGENT'] as const;
export const TRIAGE_PROTOCOLS = ['WHO_IITT_ADULT', 'PEDIATRIC', 'MASS_CASUALTY', 'STANDARD'] as const;

export interface HospitalTriageRecordDocument {
  hospitalId: Types.ObjectId;
  emergencyRequestId: Types.ObjectId;
  userReportedCategory?: string;
  userReportedUrgency?: string;
  clinicalAssessmentStatus: 'UNASSESSED' | 'ASSESSED' | 'REASSESSED';
  clinicianAssignedUrgency: (typeof CLINICAL_URGENCY_LEVELS)[number];
  operationalPriority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  protocol: (typeof TRIAGE_PROTOCOLS)[number];
  patientIdentityUnknown: boolean;
  temporaryIdentifier?: string;
  assessedByStaffId?: Types.ObjectId;
  assessedByName: string;
  assessedByRole: string;
  notes?: string;
  assessedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<HospitalTriageRecordDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  emergencyRequestId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest', required: true, index: true },
  userReportedCategory: String,
  userReportedUrgency: String,
  clinicalAssessmentStatus: { type: String, enum: ['UNASSESSED', 'ASSESSED', 'REASSESSED'], default: 'ASSESSED' },
  clinicianAssignedUrgency: { type: String, enum: CLINICAL_URGENCY_LEVELS, required: true, index: true },
  operationalPriority: { type: String, enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'], required: true },
  protocol: { type: String, enum: TRIAGE_PROTOCOLS, default: 'STANDARD' },
  patientIdentityUnknown: { type: Boolean, default: false },
  temporaryIdentifier: { type: String, maxlength: 60 },
  assessedByStaffId: { type: Schema.Types.ObjectId },
  assessedByName: { type: String, required: true, trim: true, maxlength: 120 },
  assessedByRole: { type: String, required: true, trim: true, maxlength: 60 },
  notes: { type: String, maxlength: 1000 },
  assessedAt: { type: Date, required: true, default: Date.now },
}, { timestamps: true });

schema.index({ hospitalId: 1, emergencyRequestId: 1, assessedAt: -1 });

export const HospitalTriageRecordModel = model<HospitalTriageRecordDocument>('HospitalTriageRecord', schema);
