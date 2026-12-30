import express from 'express';
import { getDb, logAudit } from '../db.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler, cleanText, validate, z } from '../middleware/validate.js';

const router = express.Router();

const profileSchema = z.object({
  skills: z.string().min(2, 'Please list at least one skill').max(400),
  availability: z.string().min(2, 'Please share your availability').max(200),
  interests: z.string().min(2, 'Please specify areas of interest').max(300),
  bio: z.string().max(600).optional().default(''),
  phone: z.string().max(30).optional(),
});

const approvalSchema = z.object({
  approval_status: z.enum(['approved', 'rejected', 'pending']),
});

router.get(
  '/me',
  authenticate,
  authorize('volunteer'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    let profile = await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) {
      await db.prepare(`INSERT INTO volunteer_profiles (user_id) VALUES (?)`).run(req.user.id);
      profile = await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(req.user.id);
    }

    const stats = await db
      .prepare(
        `SELECT
          COUNT(*) AS events_registered,
          SUM(CASE WHEN attendance_status = 'present' THEN 1 ELSE 0 END) AS events_attended,
          COALESCE(SUM(CASE WHEN hours_status = 'verified' THEN hours_logged ELSE 0 END), 0) AS verified_hours,
          COALESCE(SUM(CASE WHEN hours_status = 'submitted' THEN hours_logged ELSE 0 END), 0) AS pending_hours,
          SUM(CASE WHEN certificate_code IS NOT NULL THEN 1 ELSE 0 END) AS certificates_earned
         FROM event_registrations
         WHERE volunteer_id = ?`
      )
      .get(req.user.id);

    res.json({ profile, stats });
  })
);

router.put(
  '/me',
  authenticate,
  authorize('volunteer'),
  validate(profileSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const d = req.validated;

    const existing = await db.prepare('SELECT id FROM volunteer_profiles WHERE user_id = ?').get(req.user.id);
    if (existing) {
      await db
        .prepare(
          `UPDATE volunteer_profiles
           SET skills = ?, availability = ?, interests = ?, bio = ?
           WHERE user_id = ?`
        )
        .run(cleanText(d.skills), cleanText(d.availability), cleanText(d.interests), cleanText(d.bio), req.user.id);
    } else {
      await db
        .prepare(
          `INSERT INTO volunteer_profiles (user_id, skills, availability, interests, bio, approval_status)
           VALUES (?, ?, ?, ?, ?, 'pending')`
        )
        .run(req.user.id, cleanText(d.skills), cleanText(d.availability), cleanText(d.interests), cleanText(d.bio));
    }

    if (d.phone !== undefined) {
      await db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(cleanText(d.phone), req.user.id);
    }

    const profile = await db.prepare('SELECT * FROM volunteer_profiles WHERE user_id = ?').get(req.user.id);
    res.json({ profile });
  })
);

router.get(
  '/',
  authenticate,
  authorize('admin', 'staff'),
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const volunteers = await db
      .prepare(
        `SELECT u.id, u.name, u.email, u.phone, u.status, u.created_at,
                vp.skills, vp.availability, vp.interests, vp.bio, vp.approval_status, vp.reviewed_at,
                (SELECT COUNT(*) FROM event_registrations er WHERE er.volunteer_id = u.id AND er.attendance_status = 'present') AS events_attended,
                (SELECT COALESCE(SUM(er.hours_logged), 0) FROM event_registrations er WHERE er.volunteer_id = u.id AND er.hours_status = 'verified') AS verified_hours
         FROM users u
         LEFT JOIN volunteer_profiles vp ON vp.user_id = u.id
         WHERE u.role = 'volunteer'
         ORDER BY CASE COALESCE(vp.approval_status, 'pending') WHEN 'pending' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END, u.created_at DESC`
      )
      .all();

    res.json({ volunteers });
  })
);

router.patch(
  '/:userId/approval',
  authenticate,
  authorize('admin'),
  validate(approvalSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const userId = Number(req.params.userId);
    const user = await db.prepare(`SELECT id, name, email FROM users WHERE id = ? AND role = 'volunteer'`).get(userId);
    if (!user) return res.status(404).json({ error: 'Volunteer not found.' });

    const exists = await db.prepare('SELECT id FROM volunteer_profiles WHERE user_id = ?').get(userId);
    if (!exists) {
      await db.prepare(`INSERT INTO volunteer_profiles (user_id) VALUES (?)`).run(userId);
    }

    await db
      .prepare(
        `UPDATE volunteer_profiles
         SET approval_status = ?, reviewed_by = ?, reviewed_at = datetime('now')
         WHERE user_id = ?`
      )
      .run(req.validated.approval_status, req.user.id, userId);

    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'VOLUNTEER_STATUS_UPDATED',
      entityType: 'volunteer',
      entityId: userId,
      details: `${user.name} marked ${req.validated.approval_status}`,
    });

    res.json({ message: `Volunteer marked ${req.validated.approval_status}.` });
  })
);

export default router;
