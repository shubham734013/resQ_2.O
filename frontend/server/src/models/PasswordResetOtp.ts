import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const PasswordResetOtpSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    accountId: { type: String, required: true, index: true },
    accountRole: {
      type: String,
      required: true,
      enum: ['USER', 'ADMIN', 'HOSPITAL', 'AMBULANCE_PROVIDER', 'AMBULANCE_DRIVER'],
    },
    otpHash: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: true },
    attempts: { type: Number, required: true, default: 0 },
    maxAttempts: { type: Number, required: true, default: 3 },
    verifiedAt: { type: Date, default: null },
    resetSessionHash: { type: String, default: null, index: true },
    resetSessionExpiresAt: { type: Date, default: null },
    usedAt: { type: Date, default: null },
    invalidatedAt: { type: Date, default: null },
    requestIp: { type: String, default: null },
  },
  { timestamps: true },
);

// Auto-cleanup historical OTP records after 24 hours while retaining recent records for rate-limit auditing.
PasswordResetOtpSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });
PasswordResetOtpSchema.index({ email: 1, usedAt: 1, invalidatedAt: 1, expiresAt: 1 });

export type PasswordResetOtpDocument = InferSchemaType<typeof PasswordResetOtpSchema>;
export const PasswordResetOtpModel = mongoose.model<PasswordResetOtpDocument>(
  'PasswordResetOtp',
  PasswordResetOtpSchema,
);
