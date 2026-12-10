import { Schema, model, Types } from 'mongoose';

export interface GuestEmergencySessionDocument {
  tokenHash: string;
  emergencyRequestId: Types.ObjectId;
  callbackPhone?: string;
  requestIp?: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<GuestEmergencySessionDocument>({
  tokenHash: { type: String, required: true, unique: true },
  emergencyRequestId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest', required: true, index: true },
  callbackPhone: { type: String, trim: true, maxlength: 30 },
  requestIp: { type: String, maxlength: 64 },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}, { timestamps: true });

export const GuestEmergencySessionModel = model<GuestEmergencySessionDocument>('GuestEmergencySession', schema);
