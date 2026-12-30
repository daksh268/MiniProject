import express from 'express';
import { CONFIG } from '../config.js';
import {
  generateReceiptNumber,
  generateTransactionId,
  getDb,
  logAudit,
  withTransaction,
} from '../db.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler, cleanText, csvEscape, validate, z } from '../middleware/validate.js';

const router = express.Router();

const createDonationSchema = z.object({
  campaign_id: z.coerce.number().int().positive().nullable().optional(),
  amount: z.coerce.number().min(10, 'Minimum donation amount is ₹10').max(10000000),
  donation_type: z.enum(['one-time', 'monthly', 'quarterly']),
  payment_method: z.enum(['UPI', 'Card', 'Net Banking', 'Bank Transfer']),
  is_anonymous: z.boolean().optional().default(false),
  note: z.string().max(400).optional().default(''),
});

// Create donation (Donor or Admin — FR-3.1 & FR-3.2)
// Confirmed entries are immediately locked by SQLite BEFORE UPDATE / BEFORE DELETE triggers.
router.post('/', authenticate, authorize('donor', 'admin'), validate(createDonationSchema), asyncHandler(async (req, res) => {
  const d = req.validated;
  const campaignId = d.campaign_id ? Number(d.campaign_id) : null;

  try {
    const created = await withTransaction(async (tx) => {
      if (campaignId !== null) {
        const campaign = await tx
          .prepare('SELECT id, title, status FROM campaigns WHERE id = ?')
          .get(campaignId);
        if (!campaign) {
          const err = new Error('Selected campaign not found.');
          err.status = 404;
          throw err;
        }
        if (campaign.status !== 'active') {
          const err = new Error(`Campaign "${campaign.title}" is currently ${campaign.status} and not accepting donations.`);
          err.status = 400;
          throw err;
        }
      }

      const transactionId = generateTransactionId();
      const receiptNumber = await generateReceiptNumber(tx);

      const info = await tx
        .prepare(
          `INSERT INTO donations (
            transaction_id, receipt_number, donor_id, campaign_id,
            amount, donation_type, payment_method, is_anonymous, note, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')`
        )
        .run(
          transactionId,
          receiptNumber,
          req.user.id,
          campaignId,
          d.amount,
          d.donation_type,
          d.payment_method,
          d.is_anonymous ? 1 : 0,
          cleanText(d.note)
        );

      if (campaignId !== null) {
        await tx
          .prepare(
            `UPDATE campaigns SET raised_amount = raised_amount + ?, updated_at = datetime('now') WHERE id = ?`
          )
          .run(d.amount, campaignId);
      }

      return tx
        .prepare(
          `SELECT d.*, c.title AS campaign_title, c.category AS campaign_category,
                  u.name AS donor_name, u.email AS donor_email, u.phone AS donor_phone
           FROM donations d
           JOIN users u ON u.id = d.donor_id
           LEFT JOIN campaigns c ON c.id = d.campaign_id
           WHERE d.id = ?`
        )
        .get(info.lastInsertRowid);
    });

    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'DONATION_CONFIRMED',
      entityType: 'donation',
      entityId: created.transaction_id,
      details: `Confirmed ${created.donation_type} donation of ₹${created.amount} (${created.campaign_title || 'General NGO Fund'})`,
    });

    res.status(201).json({
      donation: created,
      receipt: {
        org: CONFIG.org,
        donation: created,
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Unable to process donation.' });
  }
}));

// Donor's own complete historical donation log + supported campaigns impact updates (FR-3.3)
router.get('/my', authenticate, authorize('donor', 'admin'), asyncHandler(async (req, res) => {
  const db = getDb();
  const donations = await db
    .prepare(
      `SELECT d.*, c.title AS campaign_title, c.category AS campaign_category, c.status AS campaign_status,
              c.target_amount, c.raised_amount
       FROM donations d
       LEFT JOIN campaigns c ON c.id = d.campaign_id
       WHERE d.donor_id = ?
       ORDER BY d.created_at DESC`
    )
    .all(req.user.id);

  const summary = await db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total_contributed,
              COUNT(*) AS total_donations,
              COUNT(DISTINCT campaign_id) AS campaigns_supported,
              SUM(CASE WHEN donation_type IN ('monthly','quarterly') THEN 1 ELSE 0 END) AS recurring_count
       FROM donations
       WHERE donor_id = ?`
    )
    .get(req.user.id);

  const impactUpdates = await db
    .prepare(
      `SELECT cu.id, cu.campaign_id, cu.title, cu.summary, cu.amount_deployed, cu.created_at,
              c.title AS campaign_title, c.category
       FROM campaign_updates cu
       JOIN campaigns c ON c.id = cu.campaign_id
       WHERE cu.campaign_id IN (SELECT DISTINCT campaign_id FROM donations WHERE donor_id = ? AND campaign_id IS NOT NULL)
       ORDER BY cu.created_at DESC
       LIMIT 10`
    )
    .all(req.user.id);

  res.json({ donations, summary, impactUpdates });
}));

// Admin-only full immutable donation ledger (strict isolation from volunteers & staff — NFR 4.1!)
router.get('/', authenticate, authorize('admin'), asyncHandler(async (req, res) => {
  const db = getDb();
  const { campaign_id, search } = req.query;
  const conditions = [];
  const params = [];

  if (campaign_id === 'general') {
    conditions.push('d.campaign_id IS NULL');
  } else if (campaign_id && campaign_id !== 'all') {
    conditions.push('d.campaign_id = ?');
    params.push(Number(campaign_id));
  }
  if (search) {
    conditions.push('(d.transaction_id LIKE ? OR d.receipt_number LIKE ? OR u.name LIKE ? OR u.email LIKE ?)');
    const like = `%${String(search).trim()}%`;
    params.push(like, like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const donations = await db
    .prepare(
      `SELECT d.*, u.name AS donor_name, u.email AS donor_email, u.phone AS donor_phone,
              c.title AS campaign_title, c.category AS campaign_category
       FROM donations d
       JOIN users u ON u.id = d.donor_id
       LEFT JOIN campaigns c ON c.id = d.campaign_id
       ${where}
       ORDER BY d.created_at DESC`
    )
    .all(...params);

  res.json({ donations });
}));

// Admin export of immutable donation ledger as CSV
router.get('/export/csv', authenticate, authorize('admin'), asyncHandler(async (_req, res) => {
  const db = getDb();
  const rows = await db
    .prepare(
      `SELECT d.receipt_number, d.transaction_id, d.created_at, u.name AS donor_name, u.email AS donor_email,
              COALESCE(c.title, 'General NGO Fund') AS fund_allocation, d.amount, d.donation_type,
              d.payment_method, d.is_anonymous, d.status, d.note
       FROM donations d
       JOIN users u ON u.id = d.donor_id
       LEFT JOIN campaigns c ON c.id = d.campaign_id
       ORDER BY d.created_at DESC`
    )
    .all();

  const header = [
    'Receipt No',
    'Transaction ID',
    'Date (UTC)',
    'Donor Name',
    'Donor Email',
    'Campaign / Fund',
    'Amount (INR)',
    'Type',
    'Payment Method',
    'Anonymous',
    'Status',
    'Note',
  ].join(',');

  const lines = rows.map((r) =>
    [
      r.receipt_number,
      r.transaction_id,
      r.created_at,
      r.donor_name,
      r.donor_email,
      r.fund_allocation,
      r.amount,
      r.donation_type,
      r.payment_method,
      r.is_anonymous ? 'Yes' : 'No',
      r.status,
      r.note,
    ]
      .map(csvEscape)
      .join(',')
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="vts-ngo-donation-ledger.csv"');
  res.send([header, ...lines].join('\n'));
}));

// Automated receipt payload (only owning donor or admin can access — NFR 4.1!)
router.get('/:id/receipt', authenticate, authorize('donor', 'admin'), asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const donation = await db
    .prepare(
      `SELECT d.*, u.name AS donor_name, u.email AS donor_email, u.phone AS donor_phone,
              c.title AS campaign_title, c.category AS campaign_category
       FROM donations d
       JOIN users u ON u.id = d.donor_id
       LEFT JOIN campaigns c ON c.id = d.campaign_id
       WHERE d.id = ?`
    )
    .get(id);

  if (!donation) return res.status(404).json({ error: 'Donation record not found.' });
  if (req.user.role !== 'admin' && donation.donor_id !== req.user.id) {
    return res.status(403).json({ error: 'You are not authorized to view this receipt.' });
  }

  res.json({
    org: CONFIG.org,
    donation,
  });
}));

// Explicitly block modification/deletion of confirmed donations at API level too (Constraint 2.4)
router.put('/:id', authenticate, (_req, res) => {
  res.status(403).json({
    error: 'Confirmed donation ledger entries are immutable and cannot be modified.',
  });
});

router.patch('/:id', authenticate, (_req, res) => {
  res.status(403).json({
    error: 'Confirmed donation ledger entries are immutable and cannot be modified.',
  });
});

router.delete('/:id', authenticate, (_req, res) => {
  res.status(403).json({
    error: 'Confirmed donation ledger entries are immutable and cannot be deleted.',
  });
});

export default router;
