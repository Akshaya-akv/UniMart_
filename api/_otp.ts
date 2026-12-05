import crypto from 'node:crypto';

export function getCollegeDomain(env: Record<string, string | undefined> = process.env): string {
  return (env.VITE_COLLEGE_EMAIL_DOMAIN || 'ch.students.amrita.edu').trim().toLowerCase();
}

export function isValidInstitutionalEmail(
  email: string,
  env: Record<string, string | undefined> = process.env
): boolean {
  const clean = email.trim().toLowerCase();
  const domain = getCollegeDomain(env);
  return Boolean(clean && clean.endsWith(`@${domain}`) && clean.indexOf('@') > 0);
}

function getHmacSecret(env: Record<string, string | undefined> = process.env): string {
  return env.OTP_HMAC_SECRET || env.OUTLOOK_APP_PASSWORD || 'unimart-otp-fallback-secret';
}

export function createOtpChallenge(
  email: string,
  env: Record<string, string | undefined> = process.env
): { otp: string; challengeToken: string; expiresAt: number } {
  const cleanEmail = email.trim().toLowerCase();
  const otp = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
  const payload = `${cleanEmail}:${otp}:${expiresAt}`;
  const signature = crypto.createHmac('sha256', getHmacSecret(env)).update(payload).digest('hex');

  return {
    otp,
    expiresAt,
    challengeToken: `${expiresAt}.${signature}`,
  };
}

export function verifyOtpChallenge(
  email: string,
  otp: string,
  challengeToken: string,
  env: Record<string, string | undefined> = process.env
): { valid: boolean; reason?: string } {
  const cleanEmail = email.trim().toLowerCase();
  const cleanOtp = otp.trim();

  if (!/^\d{6}$/.test(cleanOtp)) {
    return { valid: false, reason: 'OTP must be a 6-digit number.' };
  }

  const parts = (challengeToken || '').split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Invalid verification session. Please request a new code.' };
  }

  const [expiresAtStr, signature] = parts;
  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    return { valid: false, reason: 'Verification code has expired. Please request a new one.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', getHmacSecret(env))
    .update(`${cleanEmail}:${cleanOtp}:${expiresAt}`)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: 'Incorrect 6-digit OTP code.' };
  }

  return { valid: true };
}
