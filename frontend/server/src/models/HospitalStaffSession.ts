import { Schema, model, Types } from 'mongoose';

export interface HospitalStaffSessionDocument {
  staffMemberId: Types.ObjectId;
  hospitalId: Types.ObjectId;
  tokenId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<HospitalStaffSessionDocument>({
  staffMemberId: { type: Schema.Types.ObjectId, ref: 'HospitalStaffMember', required: true, index: true },
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  tokenId: { type: String, required: true, unique: true },
  refreshTokenHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const HospitalStaffSessionModel = model<HospitalStaffSessionDocument>('HospitalStaffSession', schema);
