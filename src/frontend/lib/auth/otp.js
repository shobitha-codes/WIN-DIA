import { randomInt } from 'crypto';

export const OTP_EXPIRY_MINUTES = 10;
export const MAX_OTP_ATTEMPTS = 5;
export const OTP_LENGTH = 4;

/* === Generates a numeric OTP using a cryptographically secure source === */
export function generateOtp() {
  const min = 10 ** (OTP_LENGTH - 1);
  const max = 10 ** OTP_LENGTH;
  return randomInt(min, max).toString();
}

export function getOtpExpiry() {
  return new Date(Date.now() + OTP_EXPIRY_MINUTES * 60000).toISOString();
}