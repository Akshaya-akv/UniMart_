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

  const info = await transporter.sendMail({
    from: `"UniMart" <${smtpFrom}>`,
    to: email,
    subject: `${otp} is your UniMart verification code`,
    text: `Hi ${name},\n\nYour 6-digit UniMart verification code is: ${otp}\n\nThis code expires in 10 minutes. Do not share it with anyone.\n\n- UniMart`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; background: #ffffff; color: #18181b; padding: 28px; border-radius: 12px; border: 1px solid #e4e4e7;">
        <h2 style="margin: 0 0 8px; font-size: 18px; color: #09090b;">UniMart Verification Code</h2>
        <p style="margin: 0 0 20px; color: #52525b; font-size: 14px;">Hi ${name}, enter this 6-digit code to verify your institutional email and complete your registration:</p>
        <div style="background: #f4f4f5; border: 1px solid #d4d4d8; border-radius: 10px; padding: 16px; text-align: center; margin-bottom: 20px;">
          <span style="font-family: monospace; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #09090b;">${otp}</span>
        </div>
        <p style="margin: 0; color: #71717a; font-size: 12px;">This code expires in 10 minutes. If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });

  if (info.rejected && info.rejected.length > 0) {
    return {
      status: 502,
      data: {
        error: `Recipient mail server rejected delivery to ${email}.`,
      },
    };
  }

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
    const parsedBody =
      typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const result = await handleSendOtp(parsedBody);
    return res.status(result.status).json(result.data);
  } catch (err: any) {
    console.error('Outlook OTP send error:', err);
    return res.status(500).json({
      error: err?.message || 'Failed to send OTP email.',
    });
  }
}
