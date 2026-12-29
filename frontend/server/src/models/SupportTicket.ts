import { Schema, model, Types } from 'mongoose';

export const SUPPORT_TICKET_CATEGORIES = [
  'POST_TRIP_FEEDBACK',
  'SERVICE_ISSUE',
  'INCORRECT_HOSPITAL_INFO',
  'DRIVER_CONDUCT',
  'TECHNICAL_ISSUE',
  'PRIVACY_GRIEVANCE',
  'GENERAL',
] as const;

export interface SupportTicketDocument {
  userId?: Types.ObjectId;
  contactName?: string;
  contactEmail?: string;
  category: (typeof SUPPORT_TICKET_CATEGORIES)[number];
  subject: string;
  description: string;
  emergencyRequestId?: Types.ObjectId;
  rating?: number;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  resolutionNotes?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<SupportTicketDocument>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  contactName: { type: String, trim: true, maxlength: 120 },
  contactEmail: { type: String, trim: true, maxlength: 160 },
  category: { type: String, enum: SUPPORT_TICKET_CATEGORIES, required: true, index: true },
  subject: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  emergencyRequestId: { type: Schema.Types.ObjectId, ref: 'EmergencyRequest' },
  rating: { type: Number, min: 1, max: 5 },
  status: { type: String, enum: ['OPEN', 'IN_REVIEW', 'RESOLVED'], default: 'OPEN', index: true },
  resolutionNotes: { type: String, maxlength: 1000 },
  resolvedAt: Date,
}, { timestamps: true });

schema.index({ userId: 1, createdAt: -1 });

export const SupportTicketModel = model<SupportTicketDocument>('SupportTicket', schema);
