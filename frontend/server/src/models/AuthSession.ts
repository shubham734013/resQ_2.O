import { Schema, model } from 'mongoose';
import type { Role } from '../types/roles.js';

export interface AuthSessionDocument {
  accountId: string;
  role: Role;
  tokenId: string;
  tokenHash: string;
  ipAddress?: string;
  userAgent?: string;
  deviceLabel?: string;
  lastActiveAt?: Date;
  revokedAt?: Date;
  revokedBy?: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const authSessionSchema = new Schema<AuthSessionDocument>({
  accountId: { type: String, required: true, index: true },
  role: { type: String, required: true, index: true },
  tokenId: { type: String, required: true, unique: true },
  tokenHash: { type: String, required: true, select: false },
  ipAddress: { type: String, trim: true },
  userAgent: { type: String, trim: true },
  deviceLabel: { type: String, trim: true },
  lastActiveAt: { type: Date, default: Date.now },
  revokedAt: { type: Date, index: true },
  revokedBy: { type: String, trim: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authSessionSchema.index({ role: 1, revokedAt: 1, createdAt: -1 });

export const AuthSessionModel = model<AuthSessionDocument>('AuthSession', authSessionSchema);
