import { Schema, model, Types } from 'mongoose';

export type EmergencyMessageSenderRole = 'USER' | 'AMBULANCE_DRIVER';

export interface EmergencyMessageDocument {
  emergencyRequestId: Types.ObjectId;
  senderId: Types.ObjectId;
  senderRole: EmergencyMessageSenderRole;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<EmergencyMessageDocument>({
  emergencyRequestId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest', required: true },
  senderId: { type: Schema.Types.ObjectId, required: true },
  senderRole: { type: String, enum: ['USER', 'AMBULANCE_DRIVER'], required: true },
  body: { type: String, required: true, trim: true, maxlength: 1000 },
}, { timestamps: true });

schema.index({ emergencyRequestId: 1, createdAt: -1 });

export const EmergencyMessageModel = model<EmergencyMessageDocument>('EmergencyMessage', schema);
