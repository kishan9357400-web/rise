import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const OTP_SIGNING_SECRET =
  (process.env.OTP_SIGNING_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const OTP_MAX_ATTEMPTS = 5;
const VERIFICATION_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface OtpRecord {
  otpHash: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const otpStore = new Map<string, OtpRecord>();
const consumedTokenNonces = new Map<string, number>();

function cleanupExpiredStores(): void {
  const now = Date.now();
  for (const [email, rec] of otpStore.entries()) {
    if (rec.expiresAt <= now) {
      otpStore.delete(email);
    }
  }
  for (const [nonce, exp] of consumedTokenNonces.entries()) {
    if (exp <= now) {
      consumedTokenNonces.delete(nonce);
    }
  }
}

function normalizeEmailInput(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 254) return null;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(normalized)) return null;
  return normalized;
}

function hashOtp(email: string, otp: string): string {
  return crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(`rise-otp:${email}:${otp}`)
    .digest('hex');
}

function safeHexEqual(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length === 0 || aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function signVerificationToken(email: string): string {
  const payload = {
    email,
    exp: Date.now() + VERIFICATION_TOKEN_TTL_MS,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(`rise-verify:${encodedPayload}`)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifySignedToken(
  token: string,
  expectedEmail: string
): { valid: true; nonce: string; exp: number } | { valid: false; reason: string } {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'Malformed verification token.' };
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return { valid: false, reason: 'Malformed verification token.' };

  const expectedSig = crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(`rise-verify:${encodedPayload}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: 'Invalid verification signature.' };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as { email?: unknown; exp?: unknown; nonce?: unknown };

    if (typeof parsed.email !== 'string' || parsed.email !== expectedEmail) {
      return { valid: false, reason: 'Verification token does not match this email address.' };
    }
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return { valid: false, reason: 'Email verification expired. Please request a new OTP.' };
    }
    if (typeof parsed.nonce !== 'string' || !parsed.nonce) {
      return { valid: false, reason: 'Invalid verification nonce.' };
    }
    if (consumedTokenNonces.has(parsed.nonce)) {
      return { valid: false, reason: 'Verification token has already been used.' };
    }
    return { valid: true, nonce: parsed.nonce, exp: parsed.exp };
  } catch {
    return { valid: false, reason: 'Unable to parse verification token.' };
  }
}

async function deliverOtpEmail(
  recipientEmail: string,
  otpCode: string
): Promise<{ mode: 'resend' | 'smtp' | 'preview'; previewCode?: string }> {
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 465);
  const fromAddress = (process.env.SMTP_FROM || smtpUser || 'Rise <no-reply@rise.social>').trim();

  const subject = `${otpCode} is your Rise verification code`;
  const textBody = `Your Rise verification code is ${otpCode}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`;
  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #09090b; color: #fafafa; border-radius: 16px;">
      <h2 style="margin: 0 0 8px; font-size: 20px; color: #ffffff;">Verify your Gmail for Rise</h2>
      <p style="margin: 0 0 20px; font-size: 14px; color: #a1a1aa; line-height: 1.5;">
        Enter this 6-digit verification code to continue creating your Rise account:
      </p>
      <div style="padding: 16px; border-radius: 12px; background: #18181b; border: 1px solid #27272a; text-align: center; font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #ffffff;">
        ${otpCode}
      </div>
      <p style="margin: 20px 0 0; font-size: 12px; color: #71717a;">
        This code expires in 10 minutes. Never share it with anyone.
      </p>
    </div>
  `.trim();

  if (resendApiKey) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [recipientEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Email delivery failed (${response.status}): ${detail || 'Resend error'}`);
    }
    return { mode: 'resend' };
  }

  if (smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: fromAddress,
      to: recipientEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });

    return { mode: 'smtp' };
  }

  // Fallback when SMTP / Resend secrets are not configured yet in preview environment
  console.info(`[Rise OTP Preview] Verification code for ${recipientEmail}: ${otpCode}`);
  return { mode: 'preview', previewCode: otpCode };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/auth/send-otp', async (req: Request, res: Response) => {
    cleanupExpiredStores();
    const email = normalizeEmailInput((req.body as { email?: unknown })?.email);
    if (!email) {
      res.status(400).json({ error: 'Please enter a valid Gmail or email address.' });
      return;
    }

    const now = Date.now();
    const existing = otpStore.get(email);
    if (existing && now - existing.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000
      );
      res.status(429).json({
        error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
        retryAfterSeconds,
      });
      return;
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashOtp(email, otp);

    try {
      const delivery = await deliverOtpEmail(email, otp);
      otpStore.set(email, {
        otpHash,
        expiresAt: now + OTP_TTL_MS,
        lastSentAt: now,
        attempts: 0,
      });

      res.json({
        sent: true,
        email,
        deliveryMode: delivery.mode,
        cooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
        ...(delivery.previewCode ? { previewCode: delivery.previewCode } : {}),
      });
    } catch (err) {
      console.error('[Rise Auth] Failed to send OTP:', err);
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to send verification code to your email right now.',
      });
    }
  });

  app.post('/api/auth/verify-otp', (req: Request, res: Response) => {
    cleanupExpiredStores();
    const body = req.body as { email?: unknown; otp?: unknown };
    const email = normalizeEmailInput(body?.email);
    const otp = typeof body?.otp === 'string' ? body.otp.trim() : '';

    if (!email) {
      res.status(400).json({ error: 'Please enter a valid Gmail or email address.' });
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Please enter the 6-digit numeric verification code.' });
      return;
    }

    const record = otpStore.get(email);
    if (!record) {
      res.status(400).json({
        error: 'No active verification code found for this email. Please tap Resend OTP.',
      });
      return;
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(email);
      res.status(400).json({
        error: 'Verification code has expired. Please request a new code.',
      });
      return;
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      otpStore.delete(email);
      res.status(429).json({
        error: 'Too many incorrect attempts. Please request a new verification code.',
      });
      return;
    }

    const candidateHash = hashOtp(email, otp);
    if (!safeHexEqual(candidateHash, record.otpHash)) {
      record.attempts += 1;
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);
      if (remaining === 0) {
        otpStore.delete(email);
      }
      res.status(400).json({
        error:
          remaining > 0
            ? `Incorrect verification code. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`
            : 'Incorrect verification code. Too many failed attempts — please request a new code.',
      });
      return;
    }

    otpStore.delete(email);
    const verificationToken = signVerificationToken(email);
    res.json({
      verified: true,
      email,
      verificationToken,
    });
  });

  app.post('/api/auth/consume-verification', (req: Request, res: Response) => {
    cleanupExpiredStores();
    const body = req.body as { email?: unknown; verificationToken?: unknown };
    const email = normalizeEmailInput(body?.email);
    const verificationToken =
      typeof body?.verificationToken === 'string' ? body.verificationToken.trim() : '';

    if (!email || !verificationToken) {
      res.status(400).json({ error: 'Email verification is required before creating an account.' });
      return;
    }

    const check = verifySignedToken(verificationToken, email);
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }

    consumedTokenNonces.set(check.nonce, check.exp);
    res.json({ ok: true, email });
  });

  if (!IS_PRODUCTION) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (indexHtml.startsWith(distDir + path.sep) && fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.info(`[Rise Server] Running on http://0.0.0.0:${PORT} (prod=${IS_PRODUCTION})`);
  });
}

void startServer();
