import { Schema, model, Types } from 'mongoose';

export interface HospitalStaffActivityDocument {
  hospitalId: Types.ObjectId;
  actorId: Types.ObjectId;
  targetStaffId?: Types.ObjectId;
  action: string;
  createdAt: Date;
}

const schema = new Schema<HospitalStaffActivityDocument>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  actorId: { type: Schema.Types.ObjectId, required: true },
  targetStaffId: { type: Schema.Types.ObjectId, ref: 'HospitalStaffMember' },
  action: { type: String, required: true, maxlength: 80 },
}, { timestamps: { createdAt: true, updatedAt: false } });

schema.index({ hospitalId: 1, createdAt: -1 });

export const HospitalStaffActivityModel = model<HospitalStaffActivityDocument>('HospitalStaffActivity', schema);
