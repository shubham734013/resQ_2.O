import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export type MailSender = (message: MailMessage) => Promise<void>;

const BREVO_SMTP_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';

const isBrevoConfigured = (): boolean => Boolean(env.BREVO_API_KEY && env.MAIL_FROM);

/**
 * Delivers transactional email through the Brevo v3 SMTP Email REST API.
 * Uses the built-in fetch so no extra runtime dependency is required.
 */
const sendViaBrevo = async (message: MailMessage): Promise<void> => {
  let response: Response;
  try {
    response = await fetch(BREVO_SMTP_EMAIL_URL, {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY!,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          email: env.MAIL_FROM!,
          name: env.MAIL_FROM_NAME || 'ResQ',
        },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        ...(message.html ? { htmlContent: message.html } : {}),
      }),
    });
  } catch {
    throw new AppError(
      'EMAIL_DELIVERY_FAILED',
      'Unable to reach the email delivery service. Please try again shortly.',
      503,
    );
  }

  if (response.ok) {
    return;
  }

  // Never log the request body or OTP; only inspect status and non-sensitive error code/message.
  if (response.status === 402 || response.status === 429) {
    throw new AppError(
      'EMAIL_QUOTA_EXCEEDED',
      'Email delivery quota is temporarily exhausted. Please try again later.',
      503,
    );
  }

  if (response.status === 401 || response.status === 403) {
    console.error(`[mailer] Brevo authentication failed with status ${response.status}.`);
    throw new AppError(
      'EMAIL_DELIVERY_FAILED',
      'Email delivery service is currently unavailable. Please try again later.',
      503,
    );
  }

  console.error(`[mailer] Brevo delivery failed with status ${response.status}.`);
  throw new AppError(
    'EMAIL_DELIVERY_FAILED',
    'Unable to send verification email at this time. Please try again shortly.',
    503,
  );
};

/**
 * Default mail delivery channel using Brevo REST API.
 *
 * - When BREVO_API_KEY and MAIL_FROM are configured, delivers through Brevo.
 * - In production without Brevo configured, throws EMAIL_DELIVERY_FAILED and logs for operators.
 * - Outside production without Brevo configured, logs a non-production dev notice.
 */
export const defaultMailSender: MailSender = async (message) => {
  if (isBrevoConfigured()) {
    await sendViaBrevo(message);
    return;
  }
  if (env.NODE_ENV === 'production') {
    console.error(
      '[mailer] Brevo email delivery is not configured; transactional email was NOT sent. ' +
      'Set BREVO_API_KEY and MAIL_FROM to enable transactional email.',
    );
    throw new AppError(
      'EMAIL_DELIVERY_FAILED',
      'Email delivery is not configured on the server.',
      503,
    );
  }
  console.info(
    `[mailer][DEV ONLY - Brevo not configured] Suppressed email delivery (Subject: ${message.subject})`,
  );
};

export const sendPasswordResetOtpEmail = async (
  email: string,
  otp: string,
  expiresInMinutes = 5,
  send: MailSender = defaultMailSender,
): Promise<void> => {
  await send({
    to: email,
    subject: 'Your ResQ password reset verification code',
    text:
      'A password reset was requested for your ResQ account.\n\n' +
      `Your 6-digit verification code is: ${otp}\n\n` +
      `This code expires in ${expiresInMinutes} minutes and can only be used once.\n` +
      'Do not share this code with anyone.\n\n' +
      'If you did not request this reset, you can safely ignore this email; your password will not change.',
    html:
      '<div style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #0f172a;">' +
      '<h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 600;">ResQ Password Reset</h2>' +
      '<p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #334155;">Use the verification code below to reset your ResQ password:</p>' +
      `<div style="margin: 20px 0; padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #e11d48;">${otp}</div>` +
      `<p style="margin: 0 0 12px; font-size: 13px; color: #475569;">This code expires in <strong>${expiresInMinutes} minutes</strong> and allows up to 3 verification attempts.</p>` +
      '<p style="margin: 0; font-size: 12px; color: #64748b;">If you did not request a password reset, you can ignore this email.</p>' +
      '</div>',
  });
};

export const sendPasswordResetEmail = async (
  email: string,
  resetUrl: string,
  send: MailSender = defaultMailSender,
): Promise<void> => {
  await send({
    to: email,
    subject: 'ResQ password reset instructions',
    text:
      'A password reset was requested for your ResQ account.\n\n' +
      `Open this one-time link within 30 minutes to choose a new password:\n${resetUrl}\n\n` +
      'If you did not request this reset, you can ignore this email; your password will not change.',
    html:
      '<p>A password reset was requested for your ResQ account.</p>' +
      `<p><a href="${resetUrl}">Reset your password</a> (one-time link, valid for 30 minutes).</p>` +
      '<p>If you did not request this reset, you can ignore this email; your password will not change.</p>',
  });
};

export const sendHospitalStaffInvitationEmail = async (
  email: string,
  activationUrl: string,
  send: MailSender = sendSensitiveTransactionalEmail,
): Promise<void> => {
  await send({
    to: email,
    subject: 'Activate your ResQ hospital staff account',
    text:
      'A hospital administrator invited you to ResQ.\n\n' +
      `Open this one-time link within 24 hours to activate your account:\n${activationUrl}\n\n` +
      'If you were not expecting this invitation, you can ignore this email.',
  });
};

export const sendHospitalStaffPasswordResetEmail = async (
  email: string,
  resetUrl: string,
  send: MailSender = sendSensitiveTransactionalEmail,
): Promise<void> => {
  await send({
    to: email,
    subject: 'Reset your ResQ hospital staff password',
    text:
      'A password reset was requested for your ResQ hospital staff account.\n\n' +
      `Open this one-time link within 30 minutes to choose a new password:\n${resetUrl}\n\n` +
      'If you did not request this reset, you can ignore this email.',
  });
};

const sendSensitiveTransactionalEmail: MailSender = async (message) => {
  if (!isBrevoConfigured()) {
    throw new AppError(
      'EMAIL_DELIVERY_FAILED',
      'Secure email delivery is not configured on the server.',
      503,
    );
  }
  await sendViaBrevo(message);
};
