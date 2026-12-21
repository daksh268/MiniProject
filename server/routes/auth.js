import express from 'express';
import bcrypt from 'bcryptjs';
import { getDb, logAudit } from '../db.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { cleanText, validate, z } from '../middleware/validate.js';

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

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

// Public registration (only donor & volunteer allowed; admin/staff accounts are strictly admin-provisioned)
router.post('/register', validate(registerSchema), (req, res) => {
  const db = getDb();
  const data = req.validated;
  const email = data.email.trim().toLowerCase();

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(data.password, 10);

  db.exec('BEGIN IMMEDIATE');
  let userId;
  try {
    const result = db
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
    userId = Number(result.lastInsertRowid);

    if (data.role === 'volunteer') {
      db.prepare(
        `INSERT INTO volunteer_profiles (user_id, skills, availability, interests, bio, approval_status)
         VALUES (?, ?, ?, ?, ?, 'pending')`
      ).run(
        userId,
        cleanText(data.skills),
        cleanText(data.availability),
        cleanText(data.interests),
        cleanText(data.bio)
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const user = db
    .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE id = ?')
    .get(userId);
  const volunteerProfile =
    user.role === 'volunteer'
      ? db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(user.id)
      : null;

  logAudit({
    userId: user.id,
    userRole: user.role,
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: user.id,
    details: `${user.role} account created for ${user.email}`,
  });

  const token = signToken(user);
  res.status(201).json({ token, user: { ...user, volunteerProfile } });
});

router.post('/login', validate(loginSchema), (req, res) => {
  const db = getDb();
  const email = req.validated.email.trim().toLowerCase();
  const { password } = req.validated;

  const userRow = db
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
      ? db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(user.id)
      : null;

  logAudit({
    userId: user.id,
    userRole: user.role,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: user.id,
    details: `${user.email} signed in`,
  });

  const token = signToken(user);
  res.json({ token, user: { ...user, volunteerProfile } });
});

router.get('/me', authenticate, (req, res) => {
  const db = getDb();
  const volunteerProfile =
    req.user.role === 'volunteer'
      ? db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(req.user.id)
      : null;
  res.json({ user: { ...req.user, volunteerProfile } });
});

router.post('/change-password', authenticate, validate(changePasswordSchema), (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(req.validated.currentPassword, row.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  const nextHash = bcrypt.hashSync(req.validated.newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, req.user.id);

  logAudit({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'PASSWORD_CHANGED',
    entityType: 'user',
    entityId: req.user.id,
    details: 'User updated account password',
  });

  res.json({ message: 'Password updated successfully.' });
});

export default router;
