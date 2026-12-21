import jwt from 'jsonwebtoken';
import { CONFIG } from '../config.js';
import { getDb } from '../db.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
    },
    CONFIG.jwtSecret,
    { expiresIn: CONFIG.jwtExpiresIn }
  );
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
    const user = db
      .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE id = ?')
      .get(payload.sub);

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
