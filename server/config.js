import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IS_VERCEL = Boolean(process.env.VERCEL);
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = IS_VERCEL ? path.join(os.tmpdir(), 'vts-ngo-data') : path.join(__dirname, 'data');
export const BACKUPS_DIR = IS_VERCEL ? path.join(os.tmpdir(), 'vts-ngo-backups') : path.join(__dirname, 'backups');
export const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'sevabridge.sqlite');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');

// Ensure storage directories exist
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUPS_DIR, { recursive: true });

// Load or persist a stable JWT secret (set JWT_SECRET in env for production!)
const secretFile = path.join(DATA_DIR, '.jwt-secret');
function resolveJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (IS_VERCEL) {
    // Stable fallback across serverless instances if JWT_SECRET is not configured yet
    return crypto
      .createHash('sha256')
      .update(`vts-ngo-fallback:${process.env.VERCEL_PROJECT_ID || process.env.VERCEL_URL || 'default'}`)
      .digest('hex');
  }
  if (fs.existsSync(secretFile)) return fs.readFileSync(secretFile, 'utf8').trim();
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

export const CONFIG = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  backupIntervalMinutes: Number(process.env.BACKUP_INTERVAL_MINUTES || 360),
  backupRetentionCount: Number(process.env.BACKUP_RETENTION_COUNT || 20),
  sslKeyPath: process.env.SSL_KEY_PATH || '',
  sslCertPath: process.env.SSL_CERT_PATH || '',
  org: {
    name: process.env.ORG_NAME || 'VTS NGO',
    regNo: process.env.ORG_REG_NO || 'NGO/MH/2021/0048219',
    taxExemptionNo: process.env.ORG_80G_NO || 'AABTS9482K20214',
    address:
      process.env.ORG_ADDRESS ||
      '42 Harmony Plaza, Shivajinagar, Pune 411005, Maharashtra, India',
    email: process.env.ORG_EMAIL || 'support@vtsngo.org',
    phone: process.env.ORG_PHONE || '+91 20 2553 4910',
  },
};
