import express from 'express';
import { generateBeneficiaryCode, getDb, logAudit } from '../db.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler, cleanText, validate, z } from '../middleware/validate.js';

const router = express.Router();

router.use(authenticate, authorize('admin', 'staff'));

const beneficiarySchema = z.object({
  full_name: z.string().min(2).max(160),
  id_reference: z.string().min(3).max(60),
  contact: z.string().min(4).max(100),
  location: z.string().min(2).max(200),
  household_size: z.coerce.number().int().min(1).max(40).optional().default(1),
  vulnerability_group: z.string().min(2).max(100).optional().default('General'),
  notes: z.string().max(600).optional().default(''),
});

const aidSchema = z.object({
  beneficiary_id: z.coerce.number().int().positive(),
  campaign_id: z.coerce.number().int().positive().nullable().optional(),
  event_id: z.coerce.number().int().positive().nullable().optional(),
  aid_category: z.string().min(2).max(120),
  quantity: z.coerce.number().positive().max(100000),
  unit: z.string().min(1).max(40),
  estimated_value: z.coerce.number().min(0).max(10000000),
  distribution_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(600).optional().default(''),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { search } = req.query;
    let where = '';
    const params = [];
    if (search) {
      where = `WHERE b.full_name LIKE ? OR b.code LIKE ? OR b.location LIKE ? OR b.vulnerability_group LIKE ?`;
      const like = `%${String(search).trim()}%`;
      params.push(like, like, like, like);
    }

    const beneficiaries = await db
      .prepare(
        `SELECT b.*,
                (SELECT COUNT(*) FROM aid_distributions ad WHERE ad.beneficiary_id = b.id) AS aid_count,
                (SELECT COALESCE(SUM(ad.estimated_value), 0) FROM aid_distributions ad WHERE ad.beneficiary_id = b.id) AS total_aid_value,
                (SELECT MAX(ad.distribution_date) FROM aid_distributions ad WHERE ad.beneficiary_id = b.id) AS last_aid_date
         FROM beneficiaries b
         ${where}
         ORDER BY b.created_at DESC`
      )
      .all(...params);

    res.json({ beneficiaries });
  })
);

router.get(
  '/distributions',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { campaign_id, beneficiary_id } = req.query;
    const conditions = [];
    const params = [];

    if (campaign_id && campaign_id !== 'all') {
      if (campaign_id === 'general') conditions.push('ad.campaign_id IS NULL');
      else {
        conditions.push('ad.campaign_id = ?');
        params.push(Number(campaign_id));
      }
    }
    if (beneficiary_id) {
      conditions.push('ad.beneficiary_id = ?');
      params.push(Number(beneficiary_id));
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const distributions = await db
      .prepare(
        `SELECT ad.*, b.full_name AS beneficiary_name, b.code AS beneficiary_code, b.location AS beneficiary_location,
                c.title AS campaign_title, c.category AS campaign_category,
                e.title AS event_title, u.name AS recorded_by_name
         FROM aid_distributions ad
         JOIN beneficiaries b ON b.id = ad.beneficiary_id
         LEFT JOIN campaigns c ON c.id = ad.campaign_id
         LEFT JOIN events e ON e.id = ad.event_id
         JOIN users u ON u.id = ad.recorded_by
         ${where}
         ORDER BY ad.distribution_date DESC, ad.created_at DESC`
      )
      .all(...params);

    res.json({ distributions });
  })
);

router.post(
  '/',
  validate(beneficiarySchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const d = req.validated;
    const code = await generateBeneficiaryCode();

    const info = await db
      .prepare(
        `INSERT INTO beneficiaries (code, full_name, id_reference, contact, location, household_size, vulnerability_group, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        cleanText(d.full_name),
        cleanText(d.id_reference),
        cleanText(d.contact),
        cleanText(d.location),
        d.household_size,
        cleanText(d.vulnerability_group),
        cleanText(d.notes),
        req.user.id
      );

    const beneficiary = await db
      .prepare('SELECT * FROM beneficiaries WHERE id = ?')
      .get(info.lastInsertRowid);

    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'BENEFICIARY_CREATED',
      entityType: 'beneficiary',
      entityId: beneficiary.code,
      details: `Registered beneficiary record ${beneficiary.code}`,
    });

    res.status(201).json({ beneficiary });
  })
);

router.put(
  '/:id',
  validate(beneficiarySchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = await db.prepare('SELECT id, code FROM beneficiaries WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Beneficiary not found.' });

    const d = req.validated;
    await db
      .prepare(
        `UPDATE beneficiaries
         SET full_name = ?, id_reference = ?, contact = ?, location = ?,
             household_size = ?, vulnerability_group = ?, notes = ?
         WHERE id = ?`
      )
      .run(
        cleanText(d.full_name),
        cleanText(d.id_reference),
        cleanText(d.contact),
        cleanText(d.location),
        d.household_size,
        cleanText(d.vulnerability_group),
        cleanText(d.notes),
        id
      );

    const beneficiary = await db.prepare('SELECT * FROM beneficiaries WHERE id = ?').get(id);
    res.json({ beneficiary });
  })
);

router.delete(
  '/:id',
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = await db.prepare('SELECT id, code FROM beneficiaries WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Beneficiary not found.' });
    await db.prepare('DELETE FROM beneficiaries WHERE id = ?').run(id);
    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'BENEFICIARY_DELETED',
      entityType: 'beneficiary',
      entityId: existing.code,
      details: `Removed beneficiary record ${existing.code}`,
    });
    res.json({ message: 'Beneficiary record deleted.' });
  })
);

router.post(
  '/distributions',
  validate(aidSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const d = req.validated;

    const ben = await db.prepare('SELECT id, code FROM beneficiaries WHERE id = ?').get(d.beneficiary_id);
    if (!ben) return res.status(404).json({ error: 'Beneficiary not found.' });

    if (d.campaign_id) {
      const camp = await db.prepare('SELECT id FROM campaigns WHERE id = ?').get(d.campaign_id);
      if (!camp) return res.status(404).json({ error: 'Linked funding campaign not found.' });
    }

    const info = await db
      .prepare(
        `INSERT INTO aid_distributions (
          beneficiary_id, campaign_id, event_id, aid_category, quantity, unit,
          estimated_value, distribution_date, notes, recorded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        d.beneficiary_id,
        d.campaign_id || null,
        d.event_id || null,
        cleanText(d.aid_category),
        d.quantity,
        cleanText(d.unit),
        d.estimated_value,
        d.distribution_date,
        cleanText(d.notes),
        req.user.id
      );

    const distribution = await db
      .prepare(
        `SELECT ad.*, b.full_name AS beneficiary_name, b.code AS beneficiary_code,
                c.title AS campaign_title, u.name AS recorded_by_name
         FROM aid_distributions ad
         JOIN beneficiaries b ON b.id = ad.beneficiary_id
         LEFT JOIN campaigns c ON c.id = ad.campaign_id
         JOIN users u ON u.id = ad.recorded_by
         WHERE ad.id = ?`
      )
      .get(info.lastInsertRowid);

    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'AID_DISTRIBUTED',
      entityType: 'aid_distribution',
      entityId: distribution.id,
      details: `${distribution.aid_category} (${distribution.quantity} ${distribution.unit}) delivered to ${ben.code} linked to ${distribution.campaign_title || 'General Fund'}`,
    });

    res.status(201).json({ distribution });
  })
);

export default router;
