import express from 'express';
import { getDb, logAudit } from '../db.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler, cleanText, csvEscape, validate, z } from '../middleware/validate.js';

const router = express.Router();

router.use(authenticate, authorize('admin'));

const CATEGORIES = [
  'Program Supplies',
  'Logistics',
  'Medical Equipment',
  'Education Materials',
  'Venue & Events',
  'Staff Operations',
  'Administration',
  'Emergency Relief',
];

const expenseSchema = z.object({
  campaign_id: z.coerce.number().int().positive().nullable().optional(),
  category: z.enum(CATEGORIES),
  vendor: z.string().min(2).max(200),
  purpose: z.string().min(4).max(500),
  amount: z.coerce.number().positive('Expense amount must be greater than zero'),
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reference_no: z.string().max(80).optional().default(''),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { campaign_id, category } = req.query;
    const conditions = [];
    const params = [];

    if (campaign_id && campaign_id !== 'all') {
      if (campaign_id === 'general') conditions.push('ex.campaign_id IS NULL');
      else {
        conditions.push('ex.campaign_id = ?');
        params.push(Number(campaign_id));
      }
    }
    if (category && category !== 'All') {
      conditions.push('ex.category = ?');
      params.push(String(category));
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const expenses = await db
      .prepare(
        `SELECT ex.*, c.title AS campaign_title, u.name AS recorded_by_name
         FROM expenses ex
         LEFT JOIN campaigns c ON c.id = ex.campaign_id
         JOIN users u ON u.id = ex.recorded_by
         ${where}
         ORDER BY ex.expense_date DESC, ex.created_at DESC`
      )
      .all(...params);

    res.json({ expenses });
  })
);

router.post(
  '/',
  validate(expenseSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const d = req.validated;

    if (d.campaign_id) {
      const camp = await db.prepare('SELECT id FROM campaigns WHERE id = ?').get(d.campaign_id);
      if (!camp) return res.status(404).json({ error: 'Selected campaign not found.' });
    }

    const info = await db
      .prepare(
        `INSERT INTO expenses (campaign_id, category, vendor, purpose, amount, expense_date, reference_no, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        d.campaign_id || null,
        d.category,
        cleanText(d.vendor),
        cleanText(d.purpose),
        d.amount,
        d.expense_date,
        cleanText(d.reference_no),
        req.user.id
      );

    const expense = await db
      .prepare(
        `SELECT ex.*, c.title AS campaign_title, u.name AS recorded_by_name
         FROM expenses ex
         LEFT JOIN campaigns c ON c.id = ex.campaign_id
         JOIN users u ON u.id = ex.recorded_by
         WHERE ex.id = ?`
      )
      .get(info.lastInsertRowid);

    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'EXPENSE_LOGGED',
      entityType: 'expense',
      entityId: expense.id,
      details: `Logged ₹${expense.amount} expense to ${expense.vendor} (${expense.category})`,
    });

    res.status(201).json({ expense });
  })
);

router.put(
  '/:id',
  validate(expenseSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = await db.prepare('SELECT id FROM expenses WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Expense not found.' });

    const d = req.validated;
    await db
      .prepare(
        `UPDATE expenses
         SET campaign_id = ?, category = ?, vendor = ?, purpose = ?, amount = ?, expense_date = ?, reference_no = ?
         WHERE id = ?`
      )
      .run(
        d.campaign_id || null,
        d.category,
        cleanText(d.vendor),
        cleanText(d.purpose),
        d.amount,
        d.expense_date,
        cleanText(d.reference_no),
        id
      );

    const expense = await db
      .prepare(
        `SELECT ex.*, c.title AS campaign_title, u.name AS recorded_by_name
         FROM expenses ex
         LEFT JOIN campaigns c ON c.id = ex.campaign_id
         JOIN users u ON u.id = ex.recorded_by
         WHERE ex.id = ?`
      )
      .get(id);
    res.json({ expense });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = await db.prepare('SELECT id, vendor, amount FROM expenses WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Expense not found.' });
    await db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'EXPENSE_DELETED',
      entityType: 'expense',
      entityId: id,
      details: `Deleted expense #${id} (${existing.vendor}, ₹${existing.amount})`,
    });
    res.json({ message: 'Expense deleted.' });
  })
);

router.get(
  '/export/audit-csv',
  asyncHandler(async (_req, res) => {
    const db = getDb();

    const donations = await db
      .prepare(
        `SELECT d.created_at AS date, 'DONATION (IN)' AS entry_type, d.receipt_number AS reference,
                COALESCE(c.title, 'General NGO Fund') AS fund, d.payment_method AS party_or_method,
                d.donation_type AS category, d.amount AS credit, 0 AS debit,
                CASE WHEN d.is_anonymous = 1 THEN 'Anonymous Donor' ELSE u.name END || ' | ' || d.transaction_id AS notes
         FROM donations d
         JOIN users u ON u.id = d.donor_id
         LEFT JOIN campaigns c ON c.id = d.campaign_id`
      )
      .all();

    const expenses = await db
      .prepare(
        `SELECT ex.expense_date AS date, 'EXPENSE (OUT)' AS entry_type, ex.reference_no AS reference,
                COALESCE(c.title, 'Operational / General Fund') AS fund, ex.vendor AS party_or_method,
                ex.category AS category, 0 AS credit, ex.amount AS debit, ex.purpose AS notes
         FROM expenses ex
         LEFT JOIN campaigns c ON c.id = ex.campaign_id`
      )
      .all();

    const combined = [...donations, ...expenses].sort((a, b) =>
      String(b.date).localeCompare(String(a.date))
    );

    const totalCredit = donations.reduce((s, r) => s + Number(r.credit), 0);
    const totalDebit = expenses.reduce((s, r) => s + Number(r.debit), 0);

    const header = [
      'Date',
      'Entry Type',
      'Reference / Receipt',
      'Fund / Campaign',
      'Vendor / Method',
      'Category',
      'Credit / Inflow (INR)',
      'Debit / Outflow (INR)',
      'Notes / Traceability',
    ].join(',');

    const lines = combined.map((r) =>
      [r.date, r.entry_type, r.reference, r.fund, r.party_or_method, r.category, r.credit, r.debit, r.notes]
        .map(csvEscape)
        .join(',')
    );

    lines.push(
      ['', 'TOTAL SUMMARY', '', '', '', `Net Balance: ${(totalCredit - totalDebit).toFixed(2)}`, totalCredit.toFixed(2), totalDebit.toFixed(2), 'Audit-ready combined ledger']
        .map(csvEscape)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="vts-ngo-audit-financial-report.csv"');
    res.send([header, ...lines].join('\n'));
  })
);

export default router;
