import express from 'express';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { BACKUPS_DIR, CONFIG } from '../config.js';
import { createBackup, getDb, IS_TURSO, logAudit } from '../db.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler, cleanText, validate, z } from '../middleware/validate.js';

const router = express.Router();

router.use(authenticate, authorize('admin'));

const createStaffSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z
    .string()
    .min(8)
    .regex(/[A-Za-z]/)
    .regex(/[0-9]/),
  phone: z.string().max(30).optional().default(''),
  role: z.enum(['staff', 'admin']).optional().default('staff'),
});

router.get(
  '/analytics',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const kpis = await db
      .prepare(
        `SELECT
          (SELECT COALESCE(SUM(amount), 0) FROM donations) AS total_donations,
          (SELECT COUNT(*) FROM donations) AS donation_count,
          (SELECT COALESCE(SUM(amount), 0) FROM expenses) AS funds_utilized,
          (SELECT COUNT(*) FROM volunteer_profiles WHERE approval_status = 'approved') AS active_volunteers,
          (SELECT COUNT(*) FROM volunteer_profiles WHERE approval_status = 'pending') AS pending_volunteers,
          (SELECT COALESCE(SUM(hours_logged), 0) FROM event_registrations WHERE hours_status = 'verified') AS verified_hours,
          (SELECT COUNT(*) FROM campaigns WHERE status = 'active') AS active_campaigns,
          (SELECT COUNT(*) FROM beneficiaries) AS beneficiary_count,
          (SELECT COUNT(*) FROM aid_distributions) AS aid_distribution_count`
      )
      .get();

    kpis.remaining_balance = Number(kpis.total_donations) - Number(kpis.funds_utilized);

    const monthlyDonations = await db
      .prepare(
        `SELECT strftime('%Y-%m', created_at) AS month, COALESCE(SUM(amount), 0) AS total
         FROM donations
         GROUP BY month
         ORDER BY month ASC`
      )
      .all();

    const monthlyExpenses = await db
      .prepare(
        `SELECT strftime('%Y-%m', expense_date) AS month, COALESCE(SUM(amount), 0) AS total
         FROM expenses
         GROUP BY month
         ORDER BY month ASC`
      )
      .all();

    const monthSet = new Set([
      ...monthlyDonations.map((r) => r.month),
      ...monthlyExpenses.map((r) => r.month),
    ]);
    const donMap = new Map(monthlyDonations.map((r) => [r.month, Number(r.total)]));
    const expMap = new Map(monthlyExpenses.map((r) => [r.month, Number(r.total)]));

    const cashflow = Array.from(monthSet)
      .sort()
      .slice(-8)
      .map((m) => ({
        month: m,
        donations: donMap.get(m) || 0,
        expenses: expMap.get(m) || 0,
      }));

    const campaignSummary = await db
      .prepare(
        `SELECT c.id, c.title, c.category, c.status, c.target_amount, c.raised_amount,
                (SELECT COALESCE(SUM(ex.amount), 0) FROM expenses ex WHERE ex.campaign_id = c.id) AS expenses_total,
                (SELECT COALESCE(SUM(ad.estimated_value), 0) FROM aid_distributions ad WHERE ad.campaign_id = c.id) AS aid_value,
                (SELECT COUNT(*) FROM donations d WHERE d.campaign_id = c.id) AS donor_count
         FROM campaigns c
         ORDER BY c.raised_amount DESC`
      )
      .all();

    const expenseByCategory = await db
      .prepare(
        `SELECT category, COALESCE(SUM(amount), 0) AS total
         FROM expenses
         GROUP BY category
         ORDER BY total DESC`
      )
      .all();

    res.json({
      org: CONFIG.org,
      database: IS_TURSO ? 'turso-cloud-sqlite' : 'local-sqlite',
      kpis,
      cashflow,
      campaignSummary,
      expenseByCategory,
    });
  })
);

router.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const users = await db
      .prepare(
        `SELECT id, name, email, role, phone, status, created_at
         FROM users
         ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'staff' THEN 2 WHEN 'volunteer' THEN 3 ELSE 4 END, created_at DESC`
      )
      .all();
    res.json({ users });
  })
);

router.post(
  '/users',
  validate(createStaffSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const d = req.validated;
    const email = d.email.trim().toLowerCase();
    const exists = await db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) return res.status(409).json({ error: 'Email already in use.' });

    const info = await db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, phone)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(cleanText(d.name), email, bcrypt.hashSync(d.password, 10), d.role, cleanText(d.phone));

    const user = await db
      .prepare('SELECT id, name, email, role, phone, status, created_at FROM users WHERE id = ?')
      .get(info.lastInsertRowid);

    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'STAFF_PROVISIONED',
      entityType: 'user',
      entityId: user.id,
      details: `Provisioned ${user.role} account for ${user.email}`,
    });

    res.status(201).json({ user });
  })
);

router.patch(
  '/users/:id/status',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const { status } = req.body || {};
    if (!['active', 'suspended'].includes(status)) {
      return res.status(400).json({ error: 'Status must be active or suspended.' });
    }
    if (id === req.user.id) {
      return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
    }
    await db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, id);
    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'USER_STATUS_CHANGED',
      entityType: 'user',
      entityId: id,
      details: `Account marked ${status}`,
    });
    res.json({ message: `Account marked ${status}.` });
  })
);

router.get(
  '/audit-logs',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const logs = await db
      .prepare(
        `SELECT al.*, u.name AS actor_name, u.email AS actor_email
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.user_id
         ORDER BY al.created_at DESC, al.id DESC
         LIMIT 150`
      )
      .all();
    res.json({ logs });
  })
);

router.get(
  '/backups',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const backups = await db
      .prepare(
        `SELECT b.*, u.name AS created_by_name
         FROM backups b
         LEFT JOIN users u ON u.id = b.created_by
         ORDER BY b.created_at DESC, b.id DESC`
      )
      .all();
    res.json({
      backups,
      intervalMinutes: CONFIG.backupIntervalMinutes,
      retentionCount: CONFIG.backupRetentionCount,
      isTurso: IS_TURSO,
    });
  })
);

router.post(
  '/backups',
  asyncHandler(async (req, res) => {
    try {
      const backup = await createBackup('manual', req.user.id);
      res.status(201).json({ backup });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  })
);

router.get(
  '/backups/:id/download',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const row = await db.prepare('SELECT filename FROM backups WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Backup record not found.' });

    const safeName = path.basename(row.filename);
    const fullPath = path.join(BACKUPS_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Backup file missing from storage.' });
    }

    res.download(fullPath, safeName);
  })
);

export default router;
