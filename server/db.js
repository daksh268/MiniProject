import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import { BACKUPS_DIR, CONFIG, DB_PATH } from './config.js';

let dbInstance = null;

export function getDb() {
  if (!dbInstance) {
    return initDb();
  }
  return dbInstance;
}

export function initDb() {
  if (dbInstance) return dbInstance;

  const db = new DatabaseSync(DB_PATH);

  // Performance & integrity PRAGMAs (NFR 4.2: <2s query performance & ACID reliability)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  db.exec(`
    -- Users & Role-Based Access Control (FR-1)
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'donor', 'volunteer', 'staff')),
      phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Volunteer profiles & application details (FR-4.1)
    CREATE TABLE IF NOT EXISTS volunteer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      skills TEXT NOT NULL DEFAULT '',
      availability TEXT NOT NULL DEFAULT '',
      interests TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      approval_status TEXT NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending', 'approved', 'rejected')),
      reviewed_by INTEGER REFERENCES users(id),
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Fundraising Campaigns (FR-2)
    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Education', 'Healthcare', 'Relief', 'Food & Nutrition', 'Clean Water', 'Environment', 'Community')),
      description TEXT NOT NULL,
      target_amount REAL NOT NULL CHECK(target_amount > 0),
      raised_amount REAL NOT NULL DEFAULT 0 CHECK(raised_amount >= 0),
      deadline TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'paused', 'closed')),
      location TEXT NOT NULL DEFAULT '',
      image_key TEXT NOT NULL DEFAULT 'education',
      image_url TEXT NOT NULL DEFAULT '',
      image_urls TEXT NOT NULL DEFAULT '[]',
      unit_cost REAL NOT NULL DEFAULT 0 CHECK(unit_cost >= 0),
      unit_label TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Confirmed Donation Financial Ledger (FR-3 & Constraint 2.4: IMMUTABLE)
    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id TEXT NOT NULL UNIQUE,
      receipt_number TEXT NOT NULL UNIQUE,
      donor_id INTEGER NOT NULL REFERENCES users(id),
      campaign_id INTEGER REFERENCES campaigns(id),
      amount REAL NOT NULL CHECK(amount > 0),
      donation_type TEXT NOT NULL CHECK(donation_type IN ('one-time', 'monthly', 'quarterly')),
      payment_method TEXT NOT NULL CHECK(payment_method IN ('UPI', 'Card', 'Net Banking', 'Bank Transfer')),
      is_anonymous INTEGER NOT NULL DEFAULT 0 CHECK(is_anonymous IN (0, 1)),
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed')),
      payment_order_id TEXT NOT NULL DEFAULT '',
      payment_gateway_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Enforce ledger immutability at the database engine layer (Constraint 2.4)
    CREATE TRIGGER IF NOT EXISTS prevent_donation_update
    BEFORE UPDATE ON donations
    BEGIN
      SELECT RAISE(ABORT, 'Confirmed donation ledger entries are immutable and cannot be modified.');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_donation_delete
    BEFORE DELETE ON donations
    BEGIN
      SELECT RAISE(ABORT, 'Confirmed donation ledger entries are immutable and cannot be deleted.');
    END;

    -- Field Events & Volunteer Drives (FR-4.2)
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      campaign_id INTEGER REFERENCES campaigns(id),
      description TEXT NOT NULL,
      event_date TEXT NOT NULL,
      event_time TEXT NOT NULL DEFAULT '09:00 AM',
      location TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 30 CHECK(capacity > 0),
      status TEXT NOT NULL DEFAULT 'upcoming' CHECK(status IN ('upcoming', 'completed', 'cancelled')),
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Event Registrations, Task Assignments, Attendance & Hours (FR-4.2, FR-4.3)
    CREATE TABLE IF NOT EXISTS event_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      volunteer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assigned_task TEXT NOT NULL DEFAULT 'General Field Support',
      attendance_status TEXT NOT NULL DEFAULT 'registered' CHECK(attendance_status IN ('registered', 'present', 'absent', 'excused')),
      hours_logged REAL NOT NULL DEFAULT 0 CHECK(hours_logged >= 0),
      hours_status TEXT NOT NULL DEFAULT 'none' CHECK(hours_status IN ('none', 'submitted', 'verified')),
      volunteer_notes TEXT NOT NULL DEFAULT '',
      certificate_code TEXT UNIQUE,
      marked_by INTEGER REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(event_id, volunteer_id)
    );

    -- Confidential Beneficiary Records (FR-5.1, NFR 4.1: Admin & Staff only)
    CREATE TABLE IF NOT EXISTS beneficiaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      id_reference TEXT NOT NULL,
      contact TEXT NOT NULL,
      location TEXT NOT NULL,
      household_size INTEGER NOT NULL DEFAULT 1 CHECK(household_size >= 1),
      vulnerability_group TEXT NOT NULL DEFAULT 'General',
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Aid Distributions linked to Campaigns for end-to-end fund traceability (FR-5.2)
    CREATE TABLE IF NOT EXISTS aid_distributions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
      campaign_id INTEGER REFERENCES campaigns(id),
      event_id INTEGER REFERENCES events(id),
      aid_category TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1 CHECK(quantity > 0),
      unit TEXT NOT NULL DEFAULT 'Kit',
      estimated_value REAL NOT NULL DEFAULT 0 CHECK(estimated_value >= 0),
      distribution_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Operational & Campaign-Specific Expenses (FR-6.1)
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER REFERENCES campaigns(id),
      category TEXT NOT NULL CHECK(category IN ('Program Supplies', 'Logistics', 'Medical Equipment', 'Education Materials', 'Venue & Events', 'Staff Operations', 'Administration', 'Emergency Relief')),
      vendor TEXT NOT NULL,
      purpose TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      expense_date TEXT NOT NULL,
      reference_no TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Public Fund Utilization & Field Impact Updates (Donor Transparency)
    CREATE TABLE IF NOT EXISTS campaign_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      amount_deployed REAL NOT NULL DEFAULT 0 CHECK(amount_deployed >= 0),
      posted_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Audit Trail
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      user_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Automated Backup Registry (NFR 4.2)
    CREATE TABLE IF NOT EXISTS backups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL UNIQUE,
      size_bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      trigger_type TEXT NOT NULL CHECK(trigger_type IN ('scheduled', 'manual', 'startup')),
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- One-Time Passcodes for Email / Mobile Login & Signup (hashed via bcrypt)
    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identifier TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('email', 'mobile')),
      purpose TEXT NOT NULL CHECK(purpose IN ('login', 'register')),
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed_at TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Indexes for fast <2s dashboard queries (NFR 4.2)
    CREATE INDEX IF NOT EXISTS idx_donations_donor ON donations(donor_id);
    CREATE INDEX IF NOT EXISTS idx_donations_campaign ON donations(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_donations_created ON donations(created_at);
    CREATE INDEX IF NOT EXISTS idx_expenses_campaign ON expenses(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
    CREATE INDEX IF NOT EXISTS idx_aid_beneficiary ON aid_distributions(beneficiary_id);
    CREATE INDEX IF NOT EXISTS idx_aid_campaign ON aid_distributions(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_reg_event ON event_registrations(event_id);
    CREATE INDEX IF NOT EXISTS idx_reg_volunteer ON event_registrations(volunteer_id);
    CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_otp_identifier ON otp_codes(identifier, purpose);
  `);

  // Safe idempotent column migrations for existing databases
  const campaignCols = new Set(
    db.prepare(`PRAGMA table_info(campaigns)`).all().map((c) => c.name)
  );
  if (!campaignCols.has('image_url')) {
    db.exec(`ALTER TABLE campaigns ADD COLUMN image_url TEXT NOT NULL DEFAULT ''`);
  }
  if (!campaignCols.has('image_urls')) {
    db.exec(`ALTER TABLE campaigns ADD COLUMN image_urls TEXT NOT NULL DEFAULT '[]'`);
  }
  if (!campaignCols.has('unit_cost')) {
    db.exec(`ALTER TABLE campaigns ADD COLUMN unit_cost REAL NOT NULL DEFAULT 0 CHECK(unit_cost >= 0)`);
  }
  if (!campaignCols.has('unit_label')) {
    db.exec(`ALTER TABLE campaigns ADD COLUMN unit_label TEXT NOT NULL DEFAULT ''`);
  }

  const donationCols = new Set(
    db.prepare(`PRAGMA table_info(donations)`).all().map((c) => c.name)
  );
  if (!donationCols.has('payment_order_id')) {
    db.exec(`ALTER TABLE donations ADD COLUMN payment_order_id TEXT NOT NULL DEFAULT ''`);
  }
  if (!donationCols.has('payment_gateway_id')) {
    db.exec(`ALTER TABLE donations ADD COLUMN payment_gateway_id TEXT NOT NULL DEFAULT ''`);
  }

  dbInstance = db;
  return dbInstance;
}

export function logAudit({ userId = null, userRole = null, action, entityType, entityId = null, details = '' }) {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (user_id, user_role, action, entity_type, entity_id, details)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(userId, userRole, action, entityType, entityId == null ? null : String(entityId), details);
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

export function generateTransactionId() {
  const year = new Date().getUTCFullYear();
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TXN-${year}-${rand}`;
}

export function generateReceiptNumber() {
  const db = getDb();
  const year = new Date().getUTCFullYear();
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM donations').get();
  return `RCPT-${year}-${String(row.nextId).padStart(5, '0')}`;
}

export function generateBeneficiaryCode() {
  const db = getDb();
  const year = new Date().getUTCFullYear();
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM beneficiaries').get();
  return `BEN-${year}-${String(row.nextId).padStart(4, '0')}`;
}

export function generateCertificateCode() {
  const year = new Date().getUTCFullYear();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CERT-${year}-${rand}`;
}

/**
 * Create a consistent snapshot backup of the SQLite database using node:sqlite backup().
 * Satisfies NFR 4.2: Automated database backups to ensure zero loss of donation & ledger records.
 */
export async function createBackup(triggerType = 'manual', createdBy = null) {
  const db = getDb();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `vts-ngo-backup-${timestamp}.sqlite`;
  const targetPath = path.join(BACKUPS_DIR, filename);

  await sqliteBackup(db, targetPath);

  const fileBuffer = fs.readFileSync(targetPath);
  const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  const sizeBytes = fileBuffer.length;

  const info = db
    .prepare(
      `INSERT INTO backups (filename, size_bytes, sha256, trigger_type, created_by)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(filename, sizeBytes, sha256, triggerType, createdBy);

  // Enforce retention count
  const oldRows = db
    .prepare(`SELECT id, filename FROM backups ORDER BY id DESC LIMIT -1 OFFSET ?`)
    .all(CONFIG.backupRetentionCount);

  for (const old of oldRows) {
    const oldPath = path.join(BACKUPS_DIR, path.basename(old.filename));
    if (fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
    }
    db.prepare('DELETE FROM backups WHERE id = ?').run(old.id);
  }

  logAudit({
    userId: createdBy,
    userRole: createdBy ? 'admin' : 'system',
    action: 'BACKUP_CREATED',
    entityType: 'backup',
    entityId: info.lastInsertRowid,
    details: `${triggerType} backup ${filename} (${sizeBytes} bytes, sha256:${sha256.slice(0, 12)})`,
  });

  return {
    id: Number(info.lastInsertRowid),
    filename,
    size_bytes: sizeBytes,
    sha256,
    trigger_type: triggerType,
    created_at: new Date().toISOString(),
  };
}

let backupTimer = null;

export function startAutomatedBackups() {
  if (backupTimer) return;
  const intervalMs = Math.max(5, CONFIG.backupIntervalMinutes) * 60 * 1000;

  // Run an initial startup backup asynchronously if none was taken in the last 60 min
  const db = getDb();
  const recent = db
    .prepare(
      `SELECT id FROM backups WHERE created_at >= datetime('now', '-60 minutes') LIMIT 1`
    )
    .get();
  if (!recent) {
    createBackup('startup', null).catch((err) => {
      console.error('Startup backup failed:', err.message);
    });
  }

  backupTimer = setInterval(() => {
    createBackup('scheduled', null).catch((err) => {
      console.error('Scheduled backup failed:', err.message);
    });
  }, intervalMs);
  backupTimer.unref();
}

export function withTransaction(fn) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
