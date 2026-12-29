import { Schema, model, Types } from 'mongoose';

export interface TrackingShareTokenDocument {
  tokenHash: string;
  emergencyRequestId: Types.ObjectId;
  userId: Types.ObjectId;
  recipientLabel?: string;
  expiresAt: Date;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<TrackingShareTokenDocument>({
  tokenHash: { type: String, required: true, unique: true },
  emergencyRequestId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  recipientLabel: { type: String, trim: true, maxlength: 80 },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
}, { timestamps: true });

schema.index({ emergencyRequestId: 1, revokedAt: 1, expiresAt: 1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const TrackingShareTokenModel = model<TrackingShareTokenDocument>('TrackingShareToken', schema);
