import nodemailer from 'nodemailer';
import { CONFIG } from '../config.js';

/**
 * Normalize an identifier into either an email or digits-only mobile number.
 */
export function parseIdentifier(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;

  if (value.includes('@')) {
    const email = value.toLowerCase();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!ok) return null;
    return { channel: 'email', normalized: email, display: email };
  }

  // Strip spaces, dashes, brackets, leading +
  const digits = value.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return null;
  // Normalize Indian 10-digit numbers and +91 prefixed numbers to canonical last-10-digits lookup key
  const matchKey = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.slice(-10);
  return { channel: 'mobile', normalized: digits, matchKey, display: value };
}

export function normalizePhoneKey(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function maskTarget(channel, normalized) {
  if (channel === 'email') {
    const [local, domain] = normalized.split('@');
    const visible = local.length <= 2 ? local[0] || '*' : `${local.slice(0, 2)}***`;
    return `${visible}@${domain}`;
  }
  const d = String(normalized).replace(/\D/g, '');
  const tail = d.slice(-4);
  return `${'*'.repeat(Math.max(4, d.length - 4))}${tail}`;
}

/**
 * Deliver OTP via configured provider (SMTP for email; Twilio or Fast2SMS for SMS).
 * Fails closed with HTTP 503 when no provider env vars are configured — never exposes OTP codes in API responses.
 */
export async function deliverOtp({ channel, normalized, code, purpose }) {
  const purposeText = purpose === 'register' ? 'account verification' : 'sign in';
  const subject = `${CONFIG.org.name} — Your OTP Code: ${code}`;
  const messageText = `Your ${CONFIG.org.name} OTP for ${purposeText} is ${code}. It expires in 5 minutes. Do not share this code with anyone.`;

  if (channel === 'email') {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE } = process.env;
    if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT || 587),
        secure: SMTP_SECURE === 'true' || Number(SMTP_PORT) === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
      });

      await transporter.sendMail({
        from: SMTP_FROM || `${CONFIG.org.name} <${SMTP_USER}>`,
        to: normalized,
        subject,
        text: messageText,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; border: 1px solid #e5e3db; border-radius: 12px; padding: 28px; color: #17211f;">
            <h2 style="margin: 0 0 8px; color: #134e4a;">${CONFIG.org.name}</h2>
            <p style="margin: 0 0 18px; font-size: 14px; color: #5a6764;">Use the one-time verification code below to complete your ${purposeText}:</p>
            <div style="background: #eef7f6; border: 1px solid #aad5cf; border-radius: 10px; padding: 16px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #134e4a;">
              ${code}
            </div>
            <p style="margin: 18px 0 0; font-size: 12px; color: #5a6764;">This code expires in <strong>5 minutes</strong>. If you did not request this, you can safely ignore this email.</p>
          </div>
        `,
      });
      return { deliveryMode: 'smtp', provider: 'SMTP Email' };
    }
    const err = new Error(
      'Email OTP service is not configured. Please add SMTP_HOST, SMTP_USER, and SMTP_PASS in environment variables.'
    );
    err.status = 503;
    throw err;
  }

  // Mobile SMS delivery: Twilio or Fast2SMS
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER, FAST2SMS_API_KEY } = process.env;

  if (TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_FROM_NUMBER) {
    const toNumber = normalized.length === 10 ? `+91${normalized}` : `+${normalized}`;
    const authHeader = Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64');
    const body = new URLSearchParams({
      To: toNumber,
      From: TWILIO_FROM_NUMBER,
      Body: messageText,
    });
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text();
      console.error('Twilio SMS error:', errText);
      throw new Error('Failed to send SMS OTP via Twilio.');
    }
    return { deliveryMode: 'twilio', provider: 'Twilio SMS' };
  }

  if (FAST2SMS_API_KEY) {
    const local10 = normalized.slice(-10);
    const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: FAST2SMS_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'q',
        message: messageText,
        language: 'english',
        flash: 0,
        numbers: local10,
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      console.error('Fast2SMS error:', errText);
      throw new Error('Failed to send SMS OTP via Fast2SMS.');
    }
    return { deliveryMode: 'fast2sms', provider: 'Fast2SMS' };
  }

  const err = new Error(
    'SMS OTP service is not configured. Please add FAST2SMS_API_KEY or Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) in environment variables.'
  );
  err.status = 503;
  throw err;
}
