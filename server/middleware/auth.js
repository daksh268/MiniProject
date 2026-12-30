import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { CONFIG, IS_VERCEL } from '../config.js';
import { getDb } from '../db.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
    },
    CONFIG.jwtSecret,
    { expiresIn: CONFIG.jwtExpiresIn }
  );
}

/**
 * On Vercel ephemeral /tmp SQLite, a newly signed-up donor/volunteer can hit a different
 * serverless instance that only has the initial seed rows. Re-create that verified
 * self-registered user record in this instance's /tmp DB so their signed session keeps working.
 * Suspended accounts and admin/staff roles are never rehydrated here.
 */
function resolveOrRehydrateUser(db, payload) {
  let user = db
    .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE id = ?')
    .get(payload.sub);

  if (user) {
    // Also guard against rare ephemeral ID collision where a different email holds the same row ID
    if (IS_VERCEL && payload.email && user.email.toLowerCase() !== String(payload.email).toLowerCase()) {
      user = db
        .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE email = ?')
        .get(String(payload.email).toLowerCase());
    } else {
      return user;
    }
  }

  if (!user && IS_VERCEL && payload.email) {
    user = db
      .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE email = ?')
      .get(String(payload.email).toLowerCase());
  }

  if (!user && IS_VERCEL && payload.email && ['donor', 'volunteer'].includes(payload.role)) {
    const email = String(payload.email).trim().toLowerCase();
    const randomHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 8);
    db.prepare(
      `INSERT OR IGNORE INTO users (name, email, password_hash, role, phone, status)
       VALUES (?, ?, ?, ?, ?, 'active')`
    ).run(
      String(payload.name || email.split('@')[0]),
      email,
      randomHash,
      payload.role,
      String(payload.phone || '')
    );

    user = db
      .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE email = ?')
      .get(email);

    if (user && user.role === 'volunteer') {
      db.prepare(
        `INSERT OR IGNORE INTO volunteer_profiles (user_id, approval_status) VALUES (?, 'pending')`
      ).run(user.id);
    }
  }

  return user;
}

/**
 * Verifies JWT bearer token and attaches fresh user record from DB (never trusts stale role claims).
 */
export function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  const token = header.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Invalid authorization token.' });
  }

  try {
    const payload = jwt.verify(token, CONFIG.jwtSecret);
    const db = getDb();
    const user = resolveOrRehydrateUser(db, payload);

    if (!user || user.status !== 'active') {
      return res.status(401).json({ error: 'Account is inactive or no longer exists.' });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
  }
}

/**
 * Strict server-side Role-Based Access Control (FR-1.2 & NFR 4.1).
 */
export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}

/**
 * Optional auth helper for public routes that personalize results when signed in.
 */
export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return next();
  try {
    const payload = jwt.verify(header.slice(7).trim(), CONFIG.jwtSecret);
    const db = getDb();
    const user = db
      .prepare('SELECT id, name, email, role, phone, status FROM users WHERE id = ?')
      .get(payload.sub);
    if (user && user.status === 'active') req.user = user;
  } catch {
    // ignore invalid optional token
  }
  next();
}
