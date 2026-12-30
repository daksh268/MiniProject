import express from 'express';
import { getDb, logAudit } from '../db.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler, cleanText, validate, z } from '../middleware/validate.js';

const router = express.Router();

const CATEGORIES = [
  'Education',
  'Healthcare',
  'Relief',
  'Food & Nutrition',
  'Clean Water',
  'Environment',
  'Community',
];

const IMAGE_KEYS = ['education', 'healthcare', 'relief', 'food', 'water', 'environment', 'community'];

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

function isSafeImageUrl(val) {
  if (!val) return true;
  const s = val.trim();
  if (SAFE_DATA_IMAGE_RE.test(s)) return s.length <= 2_500_000;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const MAX_CAMPAIGN_IMAGES = 5;

function parseImageUrls(row) {
  if (!row) return [];
  let parsed = [];
  if (row.image_urls) {
    try {
      const arr = JSON.parse(row.image_urls);
      if (Array.isArray(arr)) parsed = arr.filter((u) => typeof u === 'string' && u.trim());
    } catch {
      parsed = [];
    }
  }
  if (parsed.length === 0 && row.image_url && row.image_url.trim()) {
    parsed = [row.image_url.trim()];
  }
  return parsed.slice(0, MAX_CAMPAIGN_IMAGES);
}

function hydrateCampaign(row) {
  if (!row) return row;
  const imageUrls = parseImageUrls(row);
  return {
    ...row,
    image_url: imageUrls[0] || '',
    image_urls: imageUrls,
  };
}

const campaignSchema = z.object({
  title: z.string().min(4, 'Title must be at least 4 characters').max(200),
  category: z.enum(CATEGORIES),
  description: z.string().min(10, 'Description must be at least 10 characters').max(2000),
  target_amount: z.coerce.number().positive('Target amount must be greater than zero'),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Deadline must be YYYY-MM-DD'),
  status: z.enum(['active', 'paused', 'closed']).optional().default('active'),
  location: z.string().max(200).optional().default(''),
  image_key: z.enum(IMAGE_KEYS).optional(),
  image_url: z
    .string()
    .max(2_500_000, 'Image is too large (max ~1.8 MB after compression)')
    .optional()
    .default('')
    .refine(isSafeImageUrl, 'Image must be a valid https:// URL or PNG/JPG/WEBP/GIF upload'),
  image_urls: z
    .array(
      z
        .string()
        .min(1)
        .max(1_500_000, 'Each image must be under ~1.1 MB after compression')
        .refine(isSafeImageUrl, 'Every image must be a valid https:// URL or PNG/JPG/WEBP/GIF upload')
    )
    .max(MAX_CAMPAIGN_IMAGES, `Maximum ${MAX_CAMPAIGN_IMAGES} images are allowed per campaign`)
    .optional(),
  unit_cost: z.coerce.number().min(0, 'Unit expense cannot be negative').max(10_000_000).optional().default(0),
  unit_label: z.string().max(100, 'Unit label must be under 100 characters').optional().default(''),
});

function resolveImageList(d) {
  if (Array.isArray(d.image_urls)) {
    return d.image_urls.map((u) => u.trim()).filter(Boolean).slice(0, MAX_CAMPAIGN_IMAGES);
  }
  const single = (d.image_url || '').trim();
  return single ? [single] : [];
}

const statusSchema = z.object({
  status: z.enum(['active', 'paused', 'closed']),
});

const updatePostSchema = z.object({
  title: z.string().min(4).max(200),
  summary: z.string().min(10).max(2000),
  amount_deployed: z.coerce.number().min(0).optional().default(0),
});

function defaultImageKey(category) {
  const map = {
    Education: 'education',
    Healthcare: 'healthcare',
    Relief: 'relief',
    'Food & Nutrition': 'food',
    'Clean Water': 'water',
    Environment: 'environment',
    Community: 'community',
  };
  return map[category] || 'community';
}

// Create campaign (Admin only — FR-2.1)
router.post('/', authenticate, authorize('admin'), validate(campaignSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const d = req.validated;
  const imgKey = d.image_key || defaultImageKey(d.category);
  const imageList = resolveImageList(d);
  const coverUrl = imageList[0] || '';

  const info = await db
    .prepare(
      `INSERT INTO campaigns (title, category, description, target_amount, deadline, status, location, image_key, image_url, image_urls, unit_cost, unit_label, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanText(d.title),
      d.category,
      cleanText(d.description),
      d.target_amount,
      d.deadline,
      d.status,
      cleanText(d.location),
      imgKey,
      coverUrl,
      JSON.stringify(imageList),
      Number(d.unit_cost || 0),
      cleanText(d.unit_label),
      req.user.id
    );

  const campaign = hydrateCampaign(
    await db.prepare('SELECT * FROM campaigns WHERE id = ?').get(info.lastInsertRowid)
  );
  await logAudit({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CAMPAIGN_CREATED',
    entityType: 'campaign',
    entityId: campaign.id,
    details: `Created campaign "${campaign.title}" (goal ${campaign.target_amount})`,
  });
  res.status(201).json({ campaign });
}));

// Update campaign (Admin only — FR-2.1)
router.put('/:id', authenticate, authorize('admin'), validate(campaignSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = await db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Campaign not found.' });

  const d = req.validated;
  const imgKey = d.image_key || defaultImageKey(d.category);
  const imageList = resolveImageList(d);
  const coverUrl = imageList[0] || '';

  await db.prepare(
    `UPDATE campaigns
     SET title = ?, category = ?, description = ?, target_amount = ?, deadline = ?,
         status = ?, location = ?, image_key = ?, image_url = ?, image_urls = ?, unit_cost = ?, unit_label = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    cleanText(d.title),
    d.category,
    cleanText(d.description),
    d.target_amount,
    d.deadline,
    d.status,
    cleanText(d.location),
    imgKey,
    coverUrl,
    JSON.stringify(imageList),
    Number(d.unit_cost || 0),
    cleanText(d.unit_label),
    id
  );

  const campaign = hydrateCampaign(await db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id));
  await logAudit({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CAMPAIGN_UPDATED',
    entityType: 'campaign',
    entityId: id,
    details: `Updated campaign "${campaign.title}"`,
  });
  res.json({ campaign });
}));

// Quick status toggle: active / paused / closed (Admin only — FR-2.1)
router.patch('/:id/status', authenticate, authorize('admin'), validate(statusSchema), asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = await db.prepare('SELECT id, title FROM campaigns WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Campaign not found.' });

  await db.prepare(`UPDATE campaigns SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    req.validated.status,
    id
  );
  const campaign = await db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id);

  await logAudit({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CAMPAIGN_STATUS_CHANGED',
    entityType: 'campaign',
    entityId: id,
    details: `Campaign "${existing.title}" marked ${req.validated.status}`,
  });
  res.json({ campaign });
}));

// Post public fund utilization update for a campaign (Admin / Staff)
router.post(
  '/:id/updates',
  authenticate,
  authorize('admin', 'staff'),
  validate(updatePostSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = await db.prepare('SELECT id, title FROM campaigns WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Campaign not found.' });

    const info = await db
      .prepare(
        `INSERT INTO campaign_updates (campaign_id, title, summary, amount_deployed, posted_by)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        id,
        cleanText(req.validated.title),
        cleanText(req.validated.summary),
        req.validated.amount_deployed,
        req.user.id
      );

    const update = await db
      .prepare('SELECT * FROM campaign_updates WHERE id = ?')
      .get(info.lastInsertRowid);

    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'IMPACT_UPDATE_POSTED',
      entityType: 'campaign_update',
      entityId: update.id,
      details: `Posted impact update for campaign "${existing.title}"`,
    });

    res.status(201).json({ update });
  })
);

// Delete campaign only if no donations are linked (protects financial ledger traceability)
router.delete('/:id', authenticate, authorize('admin'), asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = await db.prepare('SELECT id, title FROM campaigns WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Campaign not found.' });

  const donationCount = Number(
    (await db.prepare('SELECT COUNT(*) AS cnt FROM donations WHERE campaign_id = ?').get(id)).cnt
  );
  if (donationCount > 0) {
    return res.status(409).json({
      error:
        'Cannot delete a campaign that has confirmed donations. Please close or pause it instead to preserve audit traceability.',
    });
  }

  await db.prepare('DELETE FROM campaigns WHERE id = ?').run(id);
  await logAudit({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CAMPAIGN_DELETED',
    entityType: 'campaign',
    entityId: id,
    details: `Deleted campaign "${existing.title}" (no linked donations)`,
  });
  res.json({ message: 'Campaign deleted.' });
}));

export default router;
