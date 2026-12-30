import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { getDb, logAudit, withTransaction } from '../db.js';
import { deliverOtp, maskTarget, normalizePhoneKey, parseIdentifier } from '../lib/otpDelivery.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { asyncHandler, cleanText, validate, z } from '../middleware/validate.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().min(2, 'Full name is required').max(120),
  email: z.string().email('Valid email address is required').max(180),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100)
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  phone: z.string().max(30).optional().default(''),
  role: z.enum(['donor', 'volunteer']),
  // Optional volunteer application fields (FR-4.1)
  skills: z.string().max(400).optional().default(''),
  availability: z.string().max(200).optional().default(''),
  interests: z.string().max(300).optional().default(''),
  bio: z.string().max(600).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
});

const loginVerifiedSchema = z.object({
  phone: z.string().min(10, 'Enter a valid mobile number').max(30),
  email: z.string().email('Valid email address is required').max(180),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit email OTP'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

const otpSendSchema = z.object({
  identifier: z.string().min(3, 'Enter a valid email address or mobile number').max(180),
  purpose: z.enum(['login', 'register']),
});

const otpVerifyLoginSchema = z.object({
  identifier: z.string().min(3).max(180),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit OTP code'),
});

const otpVerifyRegisterSchema = z.object({
  identifier: z.string().min(3).max(180),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit OTP code'),
  name: z.string().min(2, 'Full name is required').max(120),
  role: z.enum(['donor', 'volunteer']),
  email: z.string().max(180).optional().default(''),
  phone: z.string().max(30).optional().default(''),
  password: z.string().max(100).optional().default(''),
  confirmPassword: z.string().max(100).optional().default(''),
  skills: z.string().max(400).optional().default(''),
  availability: z.string().max(200).optional().default(''),
  interests: z.string().max(300).optional().default(''),
  bio: z.string().max(600).optional().default(''),
});

async function findUserByIdentifier(db, parsed) {
  if (parsed.channel === 'email') {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.normalized);
  }
  const rows = await db.prepare(`SELECT * FROM users WHERE phone != ''`).all();
  return rows.find((u) => normalizePhoneKey(u.phone) === parsed.matchKey) || null;
}

async function findUserByPhone(db, rawPhone) {
  const key = normalizePhoneKey(rawPhone);
  if (!key || key.length < 10) return null;
  const rows = await db.prepare(`SELECT * FROM users WHERE phone != ''`).all();
  return rows.find((u) => normalizePhoneKey(u.phone) === key) || null;
}

async function verifyOtpOrThrow(db, { identifier, purpose, code }) {
  const row = await db
    .prepare(
      `SELECT * FROM otp_codes
       WHERE identifier = ? AND purpose = ? AND consumed_at IS NULL
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(identifier, purpose);

  if (!row) {
    const err = new Error('No active OTP found. Please request a new OTP.');
    err.status = 400;
    throw err;
  }

  const expiresAt = new Date(String(row.expires_at).replace(' ', 'T') + 'Z').getTime();
  if (Date.now() > expiresAt) {
    const err = new Error('This OTP has expired. Please request a new code.');
    err.status = 400;
    throw err;
  }

  if (row.attempts >= 5) {
    const err = new Error('Too many incorrect attempts. Please request a new OTP.');
    err.status = 429;
    throw err;
  }

  const match = bcrypt.compareSync(code, row.code_hash);
  if (!match) {
    await db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(row.id);
    const remaining = Math.max(0, 4 - row.attempts);
    const err = new Error(
      remaining > 0
        ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        : 'Incorrect OTP. Maximum attempts reached — please request a new code.'
    );
    err.status = 400;
    throw err;
  }

  await db.prepare(`UPDATE otp_codes SET consumed_at = datetime('now') WHERE id = ?`).run(row.id);
}

// Public registration (only donor & volunteer allowed; admin/staff accounts are strictly admin-provisioned)
router.post('/register', validate(registerSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const data = req.validated;
  const email = data.email.trim().toLowerCase();

  const existing = await db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(data.password, 10);

  const userId = await withTransaction(async (tx) => {
    const result = await tx
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, phone)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        cleanText(data.name),
        email,
        passwordHash,
        data.role,
        cleanText(data.phone)
      );
    const newUserId = Number(result.lastInsertRowid);

    if (data.role === 'volunteer') {
      await tx
        .prepare(
          `INSERT INTO volunteer_profiles (user_id, skills, availability, interests, bio, approval_status)
           VALUES (?, ?, ?, ?, ?, 'pending')`
        )
        .run(
          newUserId,
          cleanText(data.skills),
          cleanText(data.availability),
          cleanText(data.interests),
          cleanText(data.bio)
        );
    }

    return newUserId;
  });

  const user = await db
    .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE id = ?')
    .get(userId);
  const volunteerProfile =
    user.role === 'volunteer'
      ? await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(user.id)
      : null;

  await logAudit({
    userId: user.id,
    userRole: user.role,
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: user.id,
    details: `${user.role} account created for ${user.email}`,
  });

  const token = signToken(user);
  res.status(201).json({ token, user: { ...user, volunteerProfile } });
}));

router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const email = req.validated.email.trim().toLowerCase();
  const { password } = req.validated;

  const userRow = await db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(email);

  if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (userRow.status !== 'active') {
    return res.status(403).json({ error: 'This account has been suspended. Please contact the administrator.' });
  }

  const user = {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    phone: userRow.phone,
    status: userRow.status,
    created_at: userRow.created_at,
  };

  const volunteerProfile =
    user.role === 'volunteer'
      ? await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(user.id)
      : null;

  await logAudit({
    userId: user.id,
    userRole: user.role,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: user.id,
    details: `${user.email} signed in`,
  });

  const token = signToken(user);
  res.json({ token, user: { ...user, volunteerProfile } });
}));

// Unified Login: Mobile Number + Email + Email OTP + Password (2FA)
router.post('/login-verified', validate(loginVerifiedSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const { phone, code, password } = req.validated;
  const email = req.validated.email.trim().toLowerCase();

  const userRow = await db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (userRow.status !== 'active') {
    return res.status(403).json({
      error: 'This account has been suspended. Please contact the administrator.',
    });
  }

  const enteredKey = normalizePhoneKey(phone);
  if (!enteredKey || enteredKey.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
  }
  const storedKey = normalizePhoneKey(userRow.phone);
  if (storedKey && storedKey !== enteredKey) {
    return res.status(401).json({
      error: 'Mobile number does not match the registered number for this account.',
    });
  }

  try {
    await verifyOtpOrThrow(db, { identifier: email, purpose: 'login', code });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message });
  }

  const user = {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    phone: userRow.phone,
    status: userRow.status,
    created_at: userRow.created_at,
  };
  const volunteerProfile =
    user.role === 'volunteer'
      ? await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(user.id)
      : null;

  await logAudit({
    userId: user.id,
    userRole: user.role,
    action: 'USER_LOGIN_2FA',
    entityType: 'user',
    entityId: user.id,
    details: `${user.email} signed in with mobile + email OTP + password`,
  });

  const token = signToken(user);
  res.json({ token, user: { ...user, volunteerProfile } });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const db = getDb();
  const volunteerProfile =
    req.user.role === 'volunteer'
      ? await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(req.user.id)
      : null;
  res.json({ user: { ...req.user, volunteerProfile } });
}));

router.post('/change-password', authenticate, validate(changePasswordSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const row = await db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(req.validated.currentPassword, row.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  const nextHash = bcrypt.hashSync(req.validated.newPassword, 10);
  await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, req.user.id);

  await logAudit({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'PASSWORD_CHANGED',
    entityType: 'user',
    entityId: req.user.id,
    details: 'User updated account password',
  });

  res.json({ message: 'Password updated successfully.' });
}));

// Send 6-digit OTP to email or mobile number for Login or Sign Up
router.post('/otp/send', validate(otpSendSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const { identifier, purpose } = req.validated;
  const parsed = parseIdentifier(identifier);
  if (!parsed) {
    return res.status(400).json({
      error: 'Please enter a valid email address or 10-digit mobile number.',
    });
  }

  const lookupKey = parsed.channel === 'email' ? parsed.normalized : parsed.matchKey;
  const existingUser = await findUserByIdentifier(db, parsed);

  if (purpose === 'login') {
    if (!existingUser) {
      return res.status(404).json({
        error: `No account found for this ${parsed.channel === 'email' ? 'email' : 'mobile number'}. Please sign up first.`,
      });
    }
    if (existingUser.status !== 'active') {
      return res.status(403).json({
        error: 'This account has been suspended. Please contact the administrator.',
      });
    }
  } else if (existingUser) {
    return res.status(409).json({
      error: `An account already exists with this ${parsed.channel === 'email' ? 'email' : 'mobile number'}. Please log in instead.`,
    });
  }

  // Enforce 30-second resend cooldown per identifier
  const recent = await db
    .prepare(
      `SELECT created_at FROM otp_codes
       WHERE identifier = ? AND purpose = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(lookupKey, purpose);

  if (recent) {
    const elapsedSec = Math.floor(
      (Date.now() - new Date(String(recent.created_at).replace(' ', 'T') + 'Z').getTime()) / 1000
    );
    if (elapsedSec >= 0 && elapsedSec < 30) {
      return res.status(429).json({
        error: `Please wait ${30 - elapsedSec} seconds before requesting another OTP.`,
        retryAfter: 30 - elapsedSec,
      });
    }
  }

  // Invalidate prior unconsumed OTPs for this identifier & purpose
  await db.prepare(
    `UPDATE otp_codes SET consumed_at = datetime('now')
     WHERE identifier = ? AND purpose = ? AND consumed_at IS NULL`
  ).run(lookupKey, purpose);

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = bcrypt.hashSync(code, 8);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

  const otpInfo = await db.prepare(
    `INSERT INTO otp_codes (identifier, channel, purpose, code_hash, expires_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(lookupKey, parsed.channel, purpose, codeHash, expiresAt);

  try {
    const delivery = await deliverOtp({
      channel: parsed.channel,
      normalized: parsed.normalized,
      code,
      purpose,
    });

    await logAudit({
      userId: existingUser?.id || null,
      userRole: existingUser?.role || null,
      action: 'OTP_SENT',
      entityType: 'auth',
      entityId: maskTarget(parsed.channel, parsed.normalized),
      details: `${purpose} OTP sent via ${delivery.provider}`,
    });

    res.json({
      sent: true,
      channel: parsed.channel,
      maskedTarget: maskTarget(parsed.channel, parsed.normalized),
      expiresInSeconds: 300,
      cooldownSeconds: 30,
      deliveryMode: delivery.deliveryMode,
      provider: delivery.provider,
      ...(delivery.deliveryMode === 'demo' ? { demoOtp: code } : {}),
    });
  } catch (err) {
    // Delete unsent OTP record so user isn't blocked by cooldown after a delivery/config failure
    await db.prepare('DELETE FROM otp_codes WHERE id = ?').run(otpInfo.lastInsertRowid);
    console.error('OTP delivery failed:', err.message);
    res.status(err.status || 502).json({
      error: err.message || 'Could not deliver OTP right now. Please try again.',
    });
  }
}));

// Verify OTP and sign in
router.post('/otp/verify-login', validate(otpVerifyLoginSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const parsed = parseIdentifier(req.validated.identifier);
  if (!parsed) {
    return res.status(400).json({ error: 'Invalid email address or mobile number.' });
  }

  const lookupKey = parsed.channel === 'email' ? parsed.normalized : parsed.matchKey;
  const userRow = await findUserByIdentifier(db, parsed);
  if (!userRow) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  if (userRow.status !== 'active') {
    return res.status(403).json({ error: 'This account has been suspended.' });
  }

  try {
    await verifyOtpOrThrow(db, { identifier: lookupKey, purpose: 'login', code: req.validated.code });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message });
  }

  const user = {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    phone: userRow.phone,
    status: userRow.status,
    created_at: userRow.created_at,
  };
  const volunteerProfile =
    user.role === 'volunteer'
      ? await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(user.id)
      : null;

  await logAudit({
    userId: user.id,
    userRole: user.role,
    action: 'USER_LOGIN_OTP',
    entityType: 'user',
    entityId: user.id,
    details: `${user.email} signed in via ${parsed.channel} OTP`,
  });

  const token = signToken(user);
  res.json({ token, user: { ...user, volunteerProfile } });
}));

// Verify OTP and create new Donor or Volunteer account
router.post('/otp/verify-register', validate(otpVerifyRegisterSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const d = req.validated;
  const parsed = parseIdentifier(d.identifier);
  if (!parsed) {
    return res.status(400).json({ error: 'Invalid email address or mobile number.' });
  }

  const lookupKey = parsed.channel === 'email' ? parsed.normalized : parsed.matchKey;
  const existing = await findUserByIdentifier(db, parsed);
  if (existing) {
    return res.status(409).json({ error: 'An account already exists for this email/mobile.' });
  }

  // Optional secondary email/phone validation
  let emailValue = '';
  let phoneValue = '';
  if (parsed.channel === 'email') {
    emailValue = parsed.normalized;
    phoneValue = cleanText(d.phone);
    if (phoneValue && (await findUserByPhone(db, phoneValue))) {
      return res.status(409).json({ error: 'That mobile number is already linked to another account.' });
    }
  } else {
    phoneValue = cleanText(parsed.display);
    const optEmail = String(d.email || '').trim().toLowerCase();
    if (optEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(optEmail)) {
        return res.status(400).json({ error: 'Please enter a valid optional email address.' });
      }
      if (await db.prepare('SELECT id FROM users WHERE email = ?').get(optEmail)) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      emailValue = optEmail;
    } else {
      // Unique placeholder so existing receipt/table queries work cleanly for mobile-only signups
      emailValue = `${parsed.matchKey}@mobile.vtsngo.local`;
    }
  }

  // Validate password & confirmPassword BEFORE consuming OTP so typos never waste the code
  const chosenPassword = String(d.password || '');
  const confirmPassword = String(d.confirmPassword || '');
  if (chosenPassword) {
    if (chosenPassword.length < 8 || !/[A-Za-z]/.test(chosenPassword) || !/[0-9]/.test(chosenPassword)) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters and include both letters and numbers.',
      });
    }
    if (confirmPassword && chosenPassword !== confirmPassword) {
      return res.status(400).json({
        error: 'Passwords do not match.',
      });
    }
  }

  try {
    await verifyOtpOrThrow(db, { identifier: lookupKey, purpose: 'register', code: d.code });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message });
  }

  const passwordHash = bcrypt.hashSync(chosenPassword || crypto.randomBytes(24).toString('hex'), 10);

  const userId = await withTransaction(async (tx) => {
    const result = await tx
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, phone)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(cleanText(d.name), emailValue, passwordHash, d.role, phoneValue);
    const newUserId = Number(result.lastInsertRowid);

    if (d.role === 'volunteer') {
      await tx
        .prepare(
          `INSERT INTO volunteer_profiles (user_id, skills, availability, interests, bio, approval_status)
           VALUES (?, ?, ?, ?, ?, 'pending')`
        )
        .run(
          newUserId,
          cleanText(d.skills),
          cleanText(d.availability),
          cleanText(d.interests),
          cleanText(d.bio)
        );
    }
    return newUserId;
  });

  const user = await db
    .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE id = ?')
    .get(userId);
  const volunteerProfile =
    user.role === 'volunteer'
      ? await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(user.id)
      : null;

  await logAudit({
    userId: user.id,
    userRole: user.role,
    action: 'USER_REGISTERED_OTP',
    entityType: 'user',
    entityId: user.id,
    details: `${user.role} account created via ${parsed.channel} OTP`,
  });

  const token = signToken(user);
  res.status(201).json({ token, user: { ...user, volunteerProfile } });
}));

export default router;
