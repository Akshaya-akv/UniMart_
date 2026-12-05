import nodemailer from 'nodemailer';
import { createOtpChallenge, getCollegeDomain, isValidInstitutionalEmail } from './_otp.js';

interface Req {
  method?: string;
  body?: any;
}

interface Res {
  status: (code: number) => Res;
  json: (data: any) => void;
}

export async function handleSendOtp(
  body: { email?: string; name?: string },
  env: Record<string, string | undefined> = process.env
): Promise<{ status: number; data: Record<string, any> }> {
  const email = (body?.email || '').trim().toLowerCase();
  const name = (body?.name || '').trim() || 'Student';
  const domain = getCollegeDomain(env);

  if (!isValidInstitutionalEmail(email, env)) {
    return {
      status: 400,
      data: { error: `Institutional access only. Email must end with @${domain}` },
    };
  }

  const smtpUser = (env.SMTP_USER || env.OUTLOOK_EMAIL)?.trim();
  const smtpPass = (env.SMTP_PASS || env.OUTLOOK_APP_PASSWORD)?.trim();
  const smtpHost = (env.SMTP_HOST || env.OUTLOOK_SMTP_HOST || 'smtp.office365.com').trim();
  const smtpPort = Number(env.SMTP_PORT || env.OUTLOOK_SMTP_PORT || 587);
  const smtpFrom = (env.SMTP_FROM || smtpUser)?.trim();

  if (!smtpUser || !smtpPass) {
    return {
      status: 500,
      data: {
        error:
          'Email sender is not configured. Add OUTLOOK_EMAIL & OUTLOOK_APP_PASSWORD (or SMTP_HOST, SMTP_USER, SMTP_PASS) in .env and Vercel Environment Variables.',
      },
    };
  }

  const { otp, challengeToken } = createOtpChallenge(email, env);

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    requireTLS: smtpPort === 587,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  await transporter.sendMail({
    from: `"UniMart Campus Exchange" <${smtpFrom}>`,
    to: email,
    subject: `UniMart Verification Code: ${otp}`,
    text: `Hi ${name},\n\nYour 6-digit UniMart verification code is: ${otp}\n\nThis code expires in 10 minutes. Do not share it with anyone.\n\n- UniMart Campus Exchange`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; background: #09090b; color: #ffffff; padding: 32px; border-radius: 16px; border: 1px solid #27272a;">
        <h2 style="margin: 0 0 8px; font-size: 20px; letter-spacing: -0.02em;">UniMart Verification Code</h2>
        <p style="margin: 0 0 24px; color: #a1a1aa; font-size: 14px;">Hi ${name}, enter this 6-digit code to verify your institutional Outlook email and create your account:</p>
        <div style="background: #18181b; border: 1px solid #3f3f46; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #34d399;">${otp}</span>
        </div>
        <p style="margin: 0; color: #71717a; font-size: 12px;">This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });

  return {
    status: 200,
    data: {
      challengeToken,
      expiresInSeconds: 600,
    },
  };
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const result = await handleSendOtp(req.body || {});
    return res.status(result.status).json(result.data);
  } catch (err: any) {
    console.error('Outlook OTP send error:', err);
    return res.status(500).json({
      error: err?.message || 'Failed to send OTP via Outlook SMTP.',
    });
  }
}
