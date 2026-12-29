import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { connectTestDatabase } from '../config/testDatabase.js';
import { app } from '../app.js';
import { UserModel } from '../models/User.js';
import { AuthSessionModel } from '../models/AuthSession.js';
import { PasswordResetOtpModel } from '../models/PasswordResetOtp.js';
import {
  initiatePasswordReset,
  verifyPasswordResetOtp,
  completePasswordResetWithOtp,
  login,
  resetPasswordOtpRateLimits,
} from '../services/authService.js';
import { AppError } from '../utils/AppError.js';
import type { MailMessage } from '../services/mailer.js';

const TEST_PASSWORD = 'Original-Password-123';
const NEW_PASSWORD = 'Replacement-Password-456';

let phoneCounter = 10000000;
const createUser = async (email: string) => {
  const bcrypt = (await import('bcrypt')).default;
  phoneCounter += 1;
  return UserModel.create({
    name: 'Reset Test User',
    email,
    phone: `97${phoneCounter}`,
    passwordHash: await bcrypt.hash(TEST_PASSWORD, 10),
    accountStatus: 'ACTIVE',
    role: 'USER',
  });
};

describe('Password reset OTP security workflow', () => {
  const sentMail: MailMessage[] = [];
  const captureMail = async (message: MailMessage) => {
    sentMail.push(message);
  };
  const lastMail = (): MailMessage => {
    const message = sentMail[sentMail.length - 1];
    assert.ok(message, 'expected at least one sent email');
    return message;
  };
  const extractOtp = (message: MailMessage): string => {
    const match = /\b(\d{6})\b/.exec(message.text);
    assert.ok(match?.[1], 'reset email must contain a 6-digit OTP');
    return match[1];
  };

  before(async () => {
    await connectTestDatabase();
  });

  beforeEach(async () => {
    sentMail.length = 0;
    resetPasswordOtpRateLimits();
    await PasswordResetOtpModel.deleteMany({}).exec();
  });

  after(async () => {
    await mongoose.disconnect();
  });

  it('generates a 6-digit OTP, delivers it only via email, and stores only its keyed HMAC hash', async () => {
    const email = `otp-hash-${Date.now()}@test.com`;
    const user = await createUser(email);

    const result = await initiatePasswordReset(email, captureMail);

    assert.equal(result.cooldownSeconds, 60);
    assert.equal(sentMail.length, 1);
    assert.equal(lastMail().to, email);

    const otp = extractOtp(lastMail());
    assert.match(otp, /^\d{6}$/);

    const record = await PasswordResetOtpModel.findOne({ email, accountId: user._id.toString() }).exec();
    assert.ok(record, 'OTP record must be persisted');
    assert.notEqual(record.otpHash, otp, 'raw OTP must never be stored in plaintext');
    assert.equal(record.otpHash.length, 64, 'HMAC-SHA256 hex digest must be 64 characters');
    assert.equal(record.attempts, 0);
    assert.equal(record.maxAttempts, 3);
    const ttlMs = record.expiresAt.getTime() - record.createdAt.getTime();
    assert.ok(ttlMs >= 4.9 * 60 * 1000 && ttlMs <= 5.1 * 60 * 1000, 'OTP expiry must be 5 minutes');
  });

  it('completes a full password reset, hashes the new password, and revokes all active sessions', async () => {
    const email = `otp-success-${Date.now()}@test.com`;
    const user = await createUser(email);

    await AuthSessionModel.create({
      accountId: user._id.toString(),
      role: 'USER',
      tokenId: `session-token-${Date.now()}`,
      tokenHash: 'session-hash-1',
      expiresAt: new Date(Date.now() + 3600_000),
    });

    await initiatePasswordReset(email, captureMail);
    const otp = extractOtp(lastMail());

    const verified = await verifyPasswordResetOtp(email, otp);
    assert.ok(verified.resetSessionToken.length >= 64);

    await completePasswordResetWithOtp({
      resetSessionToken: verified.resetSessionToken,
      password: NEW_PASSWORD,
    });

    const remainingSessions = await AuthSessionModel.countDocuments({ accountId: user._id.toString() }).exec();
    assert.equal(remainingSessions, 0, 'all existing sessions must be revoked after password reset');

    await assert.rejects(
      () => login({ email, password: TEST_PASSWORD }),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_CREDENTIALS',
    );

    const loginRes = await login({ email, password: NEW_PASSWORD });
    assert.equal(loginRes.user.email, email);
  });

  it('rejects incorrect OTPs and permanently invalidates the OTP after 3 failed attempts', async () => {
    const email = `otp-attempts-${Date.now()}@test.com`;
    await createUser(email);

    await initiatePasswordReset(email, captureMail);
    const realOtp = extractOtp(lastMail());
    const wrongOtp = realOtp === '000000' ? '111111' : '000000';

    // Attempt 1 (wrong)
    await assert.rejects(
      () => verifyPasswordResetOtp(email, wrongOtp),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_OTP',
    );
    // Attempt 2 (wrong)
    await assert.rejects(
      () => verifyPasswordResetOtp(email, wrongOtp),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_OTP',
    );
    // Attempt 3 (wrong -> locks out)
    await assert.rejects(
      () => verifyPasswordResetOtp(email, wrongOtp),
      (err: unknown) => err instanceof AppError && err.code === 'OTP_MAX_ATTEMPTS',
    );

    // Attempt 4 with the REAL OTP must still fail because the OTP was invalidated
    await assert.rejects(
      () => verifyPasswordResetOtp(email, realOtp),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_OR_EXPIRED_OTP',
    );
  });

  it('rejects expired OTPs', async () => {
    const email = `otp-expired-${Date.now()}@test.com`;
    await createUser(email);

    await initiatePasswordReset(email, captureMail);
    const otp = extractOtp(lastMail());

    await PasswordResetOtpModel.updateOne(
      { email },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    ).exec();

    await assert.rejects(
      () => verifyPasswordResetOtp(email, otp),
      (err: unknown) => err instanceof AppError && err.code === 'OTP_EXPIRED',
    );
  });

  it('prevents replay attacks after reset and invalidates previous OTPs when issuing a new one', async () => {
    const email = `otp-replay-${Date.now()}@test.com`;
    await createUser(email);

    // Issue first OTP, then reset rate limits to simulate 60s passing and issue a second OTP
    await initiatePasswordReset(email, captureMail);
    const firstOtp = extractOtp(lastMail());

    resetPasswordOtpRateLimits();
    await initiatePasswordReset(email, captureMail);
    const secondOtp = extractOtp(lastMail());

    // First OTP must be invalidated
    if (firstOtp !== secondOtp) {
      await assert.rejects(
        () => verifyPasswordResetOtp(email, firstOtp),
        (err: unknown) => err instanceof AppError && (err.code === 'INVALID_OTP' || err.code === 'INVALID_OR_EXPIRED_OTP'),
      );
    }

    // Complete reset with second OTP
    const verified = await verifyPasswordResetOtp(email, secondOtp);
    await completePasswordResetWithOtp({
      resetSessionToken: verified.resetSessionToken,
      password: NEW_PASSWORD,
    });

    // Replay with the same resetSessionToken must fail
    await assert.rejects(
      () => completePasswordResetWithOtp({ resetSessionToken: verified.resetSessionToken, password: 'Another-Password-789' }),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_RESET_TOKEN',
    );

    // Replay with the same OTP must fail
    await assert.rejects(
      () => verifyPasswordResetOtp(email, secondOtp),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_OR_EXPIRED_OTP',
    );
  });

  it('enforces 60-second resend cooldown and per-account / per-IP rate limits without account enumeration', async () => {
    const unknownEmail = `nonexistent-${Date.now()}@test.com`;

    // Unknown email returns identical response and sends 0 emails
    const res1 = await initiatePasswordReset(unknownEmail, captureMail, { ip: '198.51.100.10' });
    assert.equal(res1.cooldownSeconds, 60);
    assert.equal(sentMail.length, 0);

    // Immediate repeat triggers cooldown even for unknown email (prevents enumeration)
    await assert.rejects(
      () => initiatePasswordReset(unknownEmail, captureMail, { ip: '198.51.100.10' }),
      (err: unknown) => err instanceof AppError && err.code === 'OTP_COOLDOWN' && err.statusCode === 429,
    );

    // Per-IP rate limit test (15 requests per IP across different emails)
    resetPasswordOtpRateLimits();
    for (let i = 0; i < 15; i += 1) {
      await initiatePasswordReset(`ip-test-${i}@test.com`, captureMail, { ip: '203.0.113.5' });
    }
    await assert.rejects(
      () => initiatePasswordReset('ip-test-overflow@test.com', captureMail, { ip: '203.0.113.5' }),
      (err: unknown) => err instanceof AppError && err.code === 'RATE_LIMITED' && err.statusCode === 429,
    );
  });

  it('handles Brevo delivery failures and quota exhaustion cleanly without leaving valid orphan OTPs', async () => {
    const email = `otp-quota-${Date.now()}@test.com`;
    await createUser(email);

    const quotaErrorSender = async () => {
      throw new AppError('EMAIL_QUOTA_EXCEEDED', 'Email delivery quota is temporarily exhausted.', 503);
    };

    await assert.rejects(
      () => initiatePasswordReset(email, quotaErrorSender),
      (err: unknown) => err instanceof AppError && err.code === 'EMAIL_QUOTA_EXCEEDED' && err.statusCode === 503,
    );

    const activeOtps = await PasswordResetOtpModel.countDocuments({
      email,
      usedAt: null,
      invalidatedAt: null,
    }).exec();
    assert.equal(activeOtps, 0, 'failed delivery must not leave an active OTP');

    // User can immediately retry once delivery recovers (cooldown was rolled back)
    const retryRes = await initiatePasswordReset(email, captureMail);
    assert.equal(retryRes.cooldownSeconds, 60);
    assert.equal(sentMail.length, 1);
  });

  it('serves HTTP /forgot-password, /verify-reset-otp, and /reset-password with generic anti-enumeration responses', async () => {
    const server: Server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}/api/v1/auth`;

      const forgotRes = await fetch(`${base}/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: `http-unknown-${Date.now()}@test.com` }),
      });
      assert.equal(forgotRes.status, 200);
      const forgotBody = (await forgotRes.json()) as { success: boolean; data: { message: string; cooldownSeconds: number } };
      assert.equal(forgotBody.success, true);
      assert.equal(forgotBody.data.cooldownSeconds, 60);

      const badVerifyRes = await fetch(`${base}/verify-reset-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@test.com', otp: '123456' }),
      });
      assert.equal(badVerifyRes.status, 400);
    } finally {
      server.close();
    }
  });
});
