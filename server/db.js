import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { BACKUPS_DIR, CONFIG, DB_PATH, IS_VERCEL } from './config.js';

export const IS_TURSO = Boolean(process.env.TURSO_DATABASE_URL);

let rawSqliteDb = null;
let tursoClient = null;
let dbAdapter = null;
let initPromise = null;

function normalizeParams(args) {
  if (args.length === 1 && Array.isArray(args[0])) return args[0];
  return args;
}

function toPlainRow(row, columns) {
  if (!row) return undefined;
  if (Array.isArray(columns) && columns.length > 0) {
    const out = {};
    for (let i = 0; i < columns.length; i += 1) {
      out[columns[i]] = row[i];
    }
    return out;
  }
  return { ...row };
}

function createSqliteAdapter(sqliteDb) {
  return {
    isTurso: false,
    async exec(sql) {
      sqliteDb.exec(sql);
    },
    prepare(sql) {
      const stmt = sqliteDb.prepare(sql);
      return {
        async get(...args) {
          const row = stmt.get(...normalizeParams(args));
          return row ? { ...row } : undefined;
        },
        async all(...args) {
          return stmt.all(...normalizeParams(args)).map((r) => ({ ...r }));
        },
        async run(...args) {
          const info = stmt.run(...normalizeParams(args));
          return {
            lastInsertRowid: Number(info.lastInsertRowid ?? 0),
            changes: Number(info.changes ?? 0),
          };
        },
      };
    },
    async transaction(fn) {
      sqliteDb.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(this);
        sqliteDb.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          sqliteDb.exec('ROLLBACK');
        } catch {
          // Ignore rollback error so original error propagates
        }
        throw err;
      }
    },
  };
}

function createExecutorAdapter(executor, isTurso = true) {
  return {
    isTurso,
    async exec(sql) {
      if (typeof executor.executeMultiple === 'function') {
        await executor.executeMultiple(sql);
        return;
      }
      // Fallback: execute statements individually inside a transaction executor
      const stmts = sql
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const s of stmts) {
        await executor.execute(s);
      }
    },
    prepare(sql) {
      return {
        async get(...args) {
          const res = await executor.execute({ sql, args: normalizeParams(args) });
          return toPlainRow(res.rows[0], res.columns);
        },
        async all(...args) {
          const res = await executor.execute({ sql, args: normalizeParams(args) });
          return res.rows.map((r) => toPlainRow(r, res.columns));
        },
        async run(...args) {
          const res = await executor.execute({ sql, args: normalizeParams(args) });
          return {
            lastInsertRowid: Number(res.lastInsertRowid ?? 0),
            changes: Number(res.rowsAffected ?? 0),
          };
        },
      };
    },
    async transaction(fn) {
      if (typeof executor.transaction !== 'function') {
        return fn(this);
      }
      const tx = await executor.transaction('write');
      try {
        const txAdapter = createExecutorAdapter(tx, true);
        const result = await fn(txAdapter);
        await tx.commit();
        return result;
      } catch (err) {
        try {
          await tx.rollback();
        } catch {
          // Ignore rollback error so original error propagates
        }
        throw err;
      } finally {
        try {
          tx.close();
        } catch {
          // Ignore close errors
        }
      }
    },
  };
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'donor', 'volunteer', 'staff')),
    phone TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS volunteer_profiles (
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
  )`,
  `CREATE TABLE IF NOT EXISTS campaigns (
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
  )`,
  `CREATE TABLE IF NOT EXISTS donations (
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
  )`,
  `CREATE TRIGGER IF NOT EXISTS prevent_donation_update
   BEFORE UPDATE ON donations
   BEGIN
     SELECT RAISE(ABORT, 'Confirmed donation ledger entries are immutable and cannot be modified.');
   END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_donation_delete
   BEFORE DELETE ON donations
   BEGIN
     SELECT RAISE(ABORT, 'Confirmed donation ledger entries are immutable and cannot be deleted.');
   END`,
  `CREATE TABLE IF NOT EXISTS events (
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
  )`,
  `CREATE TABLE IF NOT EXISTS event_registrations (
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
  )`,
  `CREATE TABLE IF NOT EXISTS beneficiaries (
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
  )`,
  `CREATE TABLE IF NOT EXISTS aid_distributions (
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
  )`,
  `CREATE TABLE IF NOT EXISTS expenses (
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
  )`,
  `CREATE TABLE IF NOT EXISTS campaign_updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    amount_deployed REAL NOT NULL DEFAULT 0 CHECK(amount_deployed >= 0),
    posted_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id),
    user_role TEXT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS backups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL UNIQUE,
    size_bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    trigger_type TEXT NOT NULL CHECK(trigger_type IN ('scheduled', 'manual', 'startup')),
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS otp_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    identifier TEXT NOT NULL,
    channel TEXT NOT NULL CHECK(channel IN ('email', 'mobile')),
    purpose TEXT NOT NULL CHECK(purpose IN ('login', 'register')),
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    consumed_at TEXT,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_donations_donor ON donations(donor_id)`,
  `CREATE INDEX IF NOT EXISTS idx_donations_campaign ON donations(campaign_id)`,
  `CREATE INDEX IF NOT EXISTS idx_donations_created ON donations(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_expenses_campaign ON expenses(campaign_id)`,
  `CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date)`,
  `CREATE INDEX IF NOT EXISTS idx_aid_beneficiary ON aid_distributions(beneficiary_id)`,
  `CREATE INDEX IF NOT EXISTS idx_aid_campaign ON aid_distributions(campaign_id)`,
  `CREATE INDEX IF NOT EXISTS idx_reg_event ON event_registrations(event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_reg_volunteer ON event_registrations(volunteer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_otp_identifier ON otp_codes(identifier, purpose)`,
];

export function getDb() {
  if (!dbAdapter) {
    throw new Error('Database not initialized yet. Call await initDb() first.');
  }
  return dbAdapter;
}

export async function initDb() {
  if (dbAdapter) return dbAdapter;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (IS_TURSO) {
      tursoClient = createClient({
        url: process.env.TURSO_DATABASE_URL.trim(),
        authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
      });
      await tursoClient.execute('PRAGMA foreign_keys = ON');
      dbAdapter = createExecutorAdapter(tursoClient, true);
      console.log('Connected to Turso cloud SQLite database.');
    } else {
      const { DatabaseSync } = await import('node:sqlite');
      rawSqliteDb = new DatabaseSync(DB_PATH);
      rawSqliteDb.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;
        PRAGMA busy_timeout = 5000;
      `);
      dbAdapter = createSqliteAdapter(rawSqliteDb);
      console.log(`Connected to local SQLite database at ${DB_PATH}`);
    }

    for (const stmt of SCHEMA_STATEMENTS) {
      await dbAdapter.exec(stmt);
    }

    // Safe idempotent column migrations for existing local / Turso databases
    const campaignCols = new Set(
      (await dbAdapter.prepare('PRAGMA table_info(campaigns)').all()).map((c) => c.name)
    );
    if (!campaignCols.has('image_url')) {
      await dbAdapter.exec(`ALTER TABLE campaigns ADD COLUMN image_url TEXT NOT NULL DEFAULT ''`);
    }
    if (!campaignCols.has('image_urls')) {
      await dbAdapter.exec(`ALTER TABLE campaigns ADD COLUMN image_urls TEXT NOT NULL DEFAULT '[]'`);
    }
    if (!campaignCols.has('unit_cost')) {
      await dbAdapter.exec(`ALTER TABLE campaigns ADD COLUMN unit_cost REAL NOT NULL DEFAULT 0 CHECK(unit_cost >= 0)`);
    }
    if (!campaignCols.has('unit_label')) {
      await dbAdapter.exec(`ALTER TABLE campaigns ADD COLUMN unit_label TEXT NOT NULL DEFAULT ''`);
    }

    const donationCols = new Set(
      (await dbAdapter.prepare('PRAGMA table_info(donations)').all()).map((c) => c.name)
    );
    if (!donationCols.has('payment_order_id')) {
      await dbAdapter.exec(`ALTER TABLE donations ADD COLUMN payment_order_id TEXT NOT NULL DEFAULT ''`);
    }
    if (!donationCols.has('payment_gateway_id')) {
      await dbAdapter.exec(`ALTER TABLE donations ADD COLUMN payment_gateway_id TEXT NOT NULL DEFAULT ''`);
    }

    return dbAdapter;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    dbAdapter = null;
    throw err;
  }
}

export async function logAudit({
  userId = null,
  userRole = null,
  action,
  entityType,
  entityId = null,
  details = '',
}) {
  try {
    const db = getDb();
    await db
      .prepare(
        `INSERT INTO audit_logs (user_id, user_role, action, entity_type, entity_id, details)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        userRole,
        action,
        entityType,
        entityId == null ? null : String(entityId),
        details
      );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

export function generateTransactionId() {
  const year = new Date().getUTCFullYear();
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TXN-${year}-${rand}`;
}

export async function generateReceiptNumber(txDb = null) {
  const db = txDb || getDb();
  const year = new Date().getUTCFullYear();
  const row = await db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM donations').get();
  return `RCPT-${year}-${String(row.nextId).padStart(5, '0')}`;
}

export async function generateBeneficiaryCode(txDb = null) {
  const db = txDb || getDb();
  const year = new Date().getUTCFullYear();
  const row = await db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM beneficiaries').get();
  return `BEN-${year}-${String(row.nextId).padStart(4, '0')}`;
}

export function generateCertificateCode() {
  const year = new Date().getUTCFullYear();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CERT-${year}-${rand}`;
}

export async function createBackup(triggerType = 'manual', createdBy = null) {
  if (IS_TURSO) {
    const db = getDb();
    const msg = 'Cloud Turso database uses automatic managed snapshots. Download CSV exports for local audit archives.';
    await logAudit({
      userId: createdBy,
      userRole: createdBy ? 'admin' : 'system',
      action: 'BACKUP_NOTE',
      entityType: 'backup',
      entityId: 'turso',
      details: msg,
    });
    const err = new Error(msg);
    err.status = 400;
    throw err;
  }

  const { backup: sqliteBackup } = await import('node:sqlite');
  const db = getDb();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `vts-ngo-backup-${timestamp}.sqlite`;
  const targetPath = path.join(BACKUPS_DIR, filename);

  await sqliteBackup(rawSqliteDb, targetPath);

  const fileBuffer = fs.readFileSync(targetPath);
  const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  const sizeBytes = fileBuffer.length;

  const info = await db
    .prepare(
      `INSERT INTO backups (filename, size_bytes, sha256, trigger_type, created_by)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(filename, sizeBytes, sha256, triggerType, createdBy);

  const oldRows = await db
    .prepare(`SELECT id, filename FROM backups ORDER BY id DESC LIMIT -1 OFFSET ?`)
    .all(CONFIG.backupRetentionCount);

  for (const old of oldRows) {
    const oldPath = path.join(BACKUPS_DIR, path.basename(old.filename));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    await db.prepare('DELETE FROM backups WHERE id = ?').run(old.id);
  }

  await logAudit({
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
  if (IS_TURSO || IS_VERCEL || backupTimer) return;
  const intervalMs = Math.max(5, CONFIG.backupIntervalMinutes) * 60 * 1000;

  (async () => {
    const db = getDb();
    const recent = await db
      .prepare(`SELECT id FROM backups WHERE created_at >= datetime('now', '-60 minutes') LIMIT 1`)
      .get();
    if (!recent) {
      await createBackup('startup', null);
    }
  })().catch((err) => {
    console.error('Startup backup failed:', err.message);
  });

  backupTimer = setInterval(() => {
    createBackup('scheduled', null).catch((err) => {
      console.error('Scheduled backup failed:', err.message);
    });
  }, intervalMs);
  backupTimer.unref();
}

export async function withTransaction(fn) {
  const db = getDb();
  return db.transaction(fn);
}
