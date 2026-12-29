import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config();
dotenv.config({ path: path.resolve(currentDir, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5001),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  RESQ_ADMIN_EMAIL: z.string().email(),
  RESQ_ADMIN_PASSWORD: z.string().min(12),
  TRUST_PROXY: z.string().optional(),
  CORS_ORIGIN: z.string().optional(),
  CORS_ORIGINS: z.string().optional(),
  DRIVER_LOCATION_UPDATE_INTERVAL_MS: z.coerce.number().int().min(1000).max(10000).default(4000),
  DRIVER_LOCATION_STALE_AFTER_MS: z.coerce.number().int().min(10000).max(3600000).default(300000),
  DRIVER_LOCATION_MAX_AGE_MS: z.coerce.number().int().min(10000).max(3600000).default(600000),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  MICROSOFT_CLIENT_ID: z.string().min(1).optional(),
  MICROSOFT_TENANT_ID: z.string().min(1).optional(),
  MICROSOFT_AUTHORITY: z.string().url().optional(),
  MICROSOFT_CLIENT_SECRET: z.string().min(1).optional(),
  MICROSOFT_REDIRECT_URI: z.string().optional(),
  // TomTom Routing, Search, and map tile server key.
  TOMTOM_API_KEY: z.string().trim().optional(),
  // Public base URL of the frontend, used to build password-reset and staff access links.
  APP_BASE_URL: z.string().url().default('http://localhost:5173'),
  // Transactional email (Brevo REST API) configuration for password recovery OTPs.
  // Delivery is enabled when BREVO_API_KEY and MAIL_FROM are both set.
  BREVO_API_KEY: z.string().trim().optional(),
  MAIL_FROM: z.string().trim().optional(),
  MAIL_FROM_NAME: z.string().trim().default('ResQ'),
  // Optional dedicated HMAC secret for keyed OTP hashing (falls back to JWT_SECRET).
  OTP_HASH_SECRET: z.string().trim().optional(),
  RESEND_API_KEY: z.string().trim().optional(),
}).transform((data) => {
  const mergedCors = (data.CORS_ORIGINS || data.CORS_ORIGIN || '').trim();
  const effectiveCors = mergedCors || (data.NODE_ENV !== 'production' ? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173' : '');
  const resolvedMicrosoftClientId =
    (data.MICROSOFT_CLIENT_ID && data.MICROSOFT_CLIENT_ID !== 'your_microsoft_client_id')
      ? data.MICROSOFT_CLIENT_ID
      : process.env.VITE_MICROSOFT_CLIENT_ID || process.env.VITE_AZURE_CLIENT_ID || data.MICROSOFT_CLIENT_ID;
  const resolvedMicrosoftTenantId =
    data.MICROSOFT_TENANT_ID || process.env.VITE_MICROSOFT_TENANT_ID || process.env.VITE_AZURE_TENANT_ID || 'common';
  const resolvedMicrosoftAuthority =
    data.MICROSOFT_AUTHORITY || `https://login.microsoftonline.com/${resolvedMicrosoftTenantId}`;
  return {
    ...data,
    MICROSOFT_CLIENT_ID: resolvedMicrosoftClientId,
    MICROSOFT_TENANT_ID: resolvedMicrosoftTenantId,
    MICROSOFT_AUTHORITY: resolvedMicrosoftAuthority,
    CORS_ORIGINS: effectiveCors,
    CORS_ORIGIN: data.CORS_ORIGIN || effectiveCors.split(',')[0] || '',
  };
});

const validatedSchema = envSchema.superRefine((value, ctx) => {
  if (value.NODE_ENV === 'production' && !value.CORS_ORIGINS.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['CORS_ORIGINS'],
      message: 'CORS_ORIGINS (or CORS_ORIGIN) is required in production',
    });
  }
  if (value.NODE_ENV === 'production' && new URL(value.APP_BASE_URL).protocol !== 'https:') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['APP_BASE_URL'],
      message: 'APP_BASE_URL must use HTTPS in production',
    });
  }
});

const parsed = validatedSchema.safeParse(process.env);

if (!parsed.success) {
  const messages = parsed.error.issues.map((issue) => {
    const field = issue.path.join('.') || 'configuration';
    return `[${field}]: ${issue.message}`;
  });
  console.error('\n❌ RESQ STARTUP CONFIGURATION ERROR:');
  messages.forEach((msg) => console.error(`  - ${msg}`));
  console.error('Please check your .env file or environment variables.\n');
  throw new Error('Invalid environment configuration:\n  ' + messages.join('\n  '));
}

export const env = parsed.data;
