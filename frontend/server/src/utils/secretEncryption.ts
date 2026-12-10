import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

const encryptionKey = () =>
  createHmac('sha256', env.JWT_SECRET).update('resq-hospital-staff-mfa-v1').digest();

export const encryptSecret = (secret: string): string => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString('base64url')).join('.');
};

export const decryptSecret = (encrypted: string): string => {
  try {
    const [ivPart, tagPart, ciphertextPart, extra] = encrypted.split('.');
    if (!ivPart || !tagPart || !ciphertextPart || extra !== undefined) throw new Error();
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivPart, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextPart, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new AppError('MFA_SECRET_UNAVAILABLE', 'The staff MFA secret could not be decrypted.', 500);
  }
};
