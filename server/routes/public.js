import express from 'express';
import { CONFIG } from '../config.js';
import { getDb } from '../db.js';
import { asyncHandler } from '../middleware/validate.js';

const router = express.Router();

function hydrateCampaignImages(row) {
  if (!row) return row;
  let list = [];
  if (row.image_urls) {
    try {
      const parsed = JSON.parse(row.image_urls);
      if (Array.isArray(parsed)) list = parsed.filter((u) => typeof u === 'string' && u.trim());
    } catch {
      list = [];
    }
  }
  if (list.length === 0 && row.image_url && row.image_url.trim()) {
    list = [row.image_url.trim()];
  }
  const sliced = list.slice(0, 5);
  return { ...row, image_url: sliced[0] || '', image_urls: sliced };
}

// Public organization metadata & real-time transparency KPIs (no PII exposed!)
router.get('/overview', asyncHandler(async (_req, res) => {
  const db = getDb();
  const totals = await db
    .prepare(
      `SELECT
        (SELECT COALESCE(SUM(amount), 0) FROM donations) AS total_donations,
        (SELECT COUNT(*) FROM donations) AS donation_count,
        (SELECT COUNT(*) FROM campaigns WHERE status = 'active') AS active_campaigns,
        (SELECT COUNT(*) FROM campaigns) AS total_campaigns,
        (SELECT COUNT(*) FROM volunteer_profiles WHERE approval_status = 'approved') AS active_volunteers,
        (SELECT COALESCE(SUM(hours_logged), 0) FROM event_registrations WHERE hours_status = 'verified') AS volunteer_hours,
        (SELECT COALESCE(SUM(amount), 0) FROM expenses) AS total_utilized,
        (SELECT COUNT(*) FROM beneficiaries) AS beneficiaries_served`
    )
    .get();

  const recentUpdates = await db
    .prepare(
      `SELECT cu.id, cu.campaign_id, cu.title, cu.summary, cu.amount_deployed, cu.created_at,
              c.title AS campaign_title, c.category
       FROM campaign_updates cu
       JOIN campaigns c ON c.id = cu.campaign_id
       ORDER BY cu.created_at DESC
       LIMIT 4`
    )
    .all();

  const upcomingEvents = await db
    .prepare(
      `SELECT e.id, e.title, e.description, e.event_date, e.event_time, e.location, e.capacity, e.status,
              c.title AS campaign_title,
              (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) AS registered_count
       FROM events e
       LEFT JOIN campaigns c ON c.id = e.campaign_id
       WHERE e.status = 'upcoming'
       ORDER BY e.event_date ASC
       LIMIT 4`
    )
    .all();

  res.json({
    org: CONFIG.org,
    stats: totals,
    recentUpdates,
    upcomingEvents,
  });
}));

// Public campaign listing with real-time progress stats (FR-2.2)
router.get('/campaigns', asyncHandler(async (req, res) => {
  const db = getDb();
  const { category, status, search } = req.query;

  const conditions = [];
  const params = [];

  if (category && category !== 'All') {
    conditions.push('c.category = ?');
    params.push(String(category));
  }
  if (status && status !== 'All') {
    conditions.push('c.status = ?');
    params.push(String(status));
  }
  if (search) {
    conditions.push('(c.title LIKE ? OR c.description LIKE ? OR c.location LIKE ?)');
    const like = `%${String(search).trim()}%`;
    params.push(like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const campaigns = (
    await db
      .prepare(
        `SELECT c.id, c.title, c.category, c.description, c.target_amount, c.raised_amount,
                c.deadline, c.status, c.location, c.image_key, c.image_url, c.image_urls, c.unit_cost, c.unit_label, c.created_at,
                (SELECT COUNT(*) FROM donations d WHERE d.campaign_id = c.id) AS donor_count,
                (SELECT COALESCE(SUM(ex.amount), 0) FROM expenses ex WHERE ex.campaign_id = c.id) AS utilized_amount,
                (SELECT COUNT(*) FROM aid_distributions ad WHERE ad.campaign_id = c.id) AS aid_count
         FROM campaigns c
         ${where}
         ORDER BY CASE c.status WHEN 'active' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END, c.created_at DESC`
      )
      .all(...params)
  ).map(hydrateCampaignImages);

  res.json({ campaigns });
}));

// Public campaign detail with utilization updates & aggregated (anonymized) stats — no donor/beneficiary PII!
router.get('/campaigns/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid campaign ID.' });
  }

  const campaign = await db
    .prepare(
      `SELECT c.id, c.title, c.category, c.description, c.target_amount, c.raised_amount,
              c.deadline, c.status, c.location, c.image_key, c.image_url, c.image_urls, c.unit_cost, c.unit_label, c.created_at, c.updated_at,
              (SELECT COUNT(*) FROM donations d WHERE d.campaign_id = c.id) AS donor_count,
              (SELECT COALESCE(SUM(ex.amount), 0) FROM expenses ex WHERE ex.campaign_id = c.id) AS utilized_amount,
              (SELECT COUNT(DISTINCT ad.beneficiary_id) FROM aid_distributions ad WHERE ad.campaign_id = c.id) AS beneficiary_count,
              (SELECT COUNT(*) FROM aid_distributions ad WHERE ad.campaign_id = c.id) AS aid_distribution_count
       FROM campaigns c
       WHERE c.id = ?`
    )
    .get(id);

  if (!campaign) {
    return res.status(404).json({ error: 'Campaign not found.' });
  }

  const hydratedCampaign = hydrateCampaignImages(campaign);

  const updates = await db
    .prepare(
      `SELECT id, title, summary, amount_deployed, created_at
       FROM campaign_updates
       WHERE campaign_id = ?
       ORDER BY created_at DESC`
    )
    .all(id);

  // Recent supporters (respects anonymity, no emails/phones/payment method details exposed!)
  const recentSupporters = await db
    .prepare(
      `SELECT CASE WHEN d.is_anonymous = 1 THEN 'Anonymous Supporter' ELSE u.name END AS supporter_name,
              d.amount, d.donation_type, d.note, d.created_at
       FROM donations d
       JOIN users u ON u.id = d.donor_id
       WHERE d.campaign_id = ?
       ORDER BY d.created_at DESC
       LIMIT 6`
    )
    .all(id);

  const expenseBreakdown = await db
    .prepare(
      `SELECT category, COALESCE(SUM(amount), 0) AS total
       FROM expenses
       WHERE campaign_id = ?
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(id);

  const events = await db
    .prepare(
      `SELECT id, title, event_date, event_time, location, status, capacity,
              (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = events.id) AS registered_count
       FROM events
       WHERE campaign_id = ?
       ORDER BY event_date DESC`
    )
    .all(id);

  res.json({ campaign: hydratedCampaign, updates, recentSupporters, expenseBreakdown, events });
}));

// Public upcoming events list
router.get('/events', asyncHandler(async (_req, res) => {
  const db = getDb();
  const events = await db
    .prepare(
      `SELECT e.id, e.title, e.description, e.event_date, e.event_time, e.location, e.capacity, e.status,
              e.campaign_id, c.title AS campaign_title,
              (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) AS registered_count
       FROM events e
       LEFT JOIN campaigns c ON c.id = e.campaign_id
       WHERE e.status != 'cancelled'
       ORDER BY CASE e.status WHEN 'upcoming' THEN 1 ELSE 2 END, e.event_date ASC`
    )
    .all();
  res.json({ events });
}));

export default router;
