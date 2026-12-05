import { verifyOtpChallenge } from './_otp.js';

interface Req {
  method?: string;
  body?: any;
}

interface Res {
  status: (code: number) => Res;
  json: (data: any) => void;
}

export function handleVerifyOtp(
  body: { email?: string; otp?: string; challengeToken?: string },
  env: Record<string, string | undefined> = process.env
): { status: number; data: Record<string, any> } {
  const email = (body?.email || '').trim().toLowerCase();
  const otp = (body?.otp || '').trim();
  const challengeToken = (body?.challengeToken || '').trim();

  const check = verifyOtpChallenge(email, otp, challengeToken, env);
  if (!check.valid) {
    return {
      status: 400,
      data: { error: check.reason || 'Invalid or expired OTP.' },
    };
  }

  return {
    status: 200,
    data: { verified: true },
  };
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const parsedBody =
      typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const result = handleVerifyOtp(parsedBody);
    return res.status(result.status).json(result.data);
  } catch (err: any) {
    console.error('Outlook OTP verify error:', err);
    return res.status(500).json({
      error: err?.message || 'Failed to verify OTP.',
    });
  }
}
