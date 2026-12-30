import express from 'express';
import { CONFIG } from '../config.js';
import { generateCertificateCode, getDb, logAudit } from '../db.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler, cleanText, validate, z } from '../middleware/validate.js';

const router = express.Router();

const eventSchema = z.object({
  title: z.string().min(4).max(200),
  campaign_id: z.coerce.number().int().positive().nullable().optional(),
  description: z.string().min(10).max(2000),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  event_time: z.string().min(2).max(40).optional().default('09:00 AM'),
  location: z.string().min(3).max(255),
  capacity: z.coerce.number().int().min(1).max(2000).optional().default(30),
  status: z.enum(['upcoming', 'completed', 'cancelled']).optional().default('upcoming'),
});

const assignSchema = z.object({
  volunteer_id: z.coerce.number().int().positive(),
  assigned_task: z.string().min(2).max(250),
});

const attendanceSchema = z.object({
  attendance_status: z.enum(['registered', 'present', 'absent', 'excused']),
  hours_logged: z.coerce.number().min(0).max(200),
  assigned_task: z.string().min(2).max(250).optional(),
  volunteer_notes: z.string().max(500).optional(),
});

const selfLogHoursSchema = z.object({
  hours_logged: z.coerce.number().min(0.5, 'Minimum 0.5 hours').max(24, 'Max 24 hours per event entry'),
  volunteer_notes: z.string().max(500).optional().default(''),
});

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const events = await db
      .prepare(
        `SELECT e.*, c.title AS campaign_title,
                (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) AS registered_count,
                (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.attendance_status = 'present') AS present_count
         FROM events e
         LEFT JOIN campaigns c ON c.id = e.campaign_id
         ORDER BY CASE e.status WHEN 'upcoming' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END, e.event_date ASC`
      )
      .all();

    if (req.user.role === 'volunteer') {
      const myRegs = await db
        .prepare('SELECT * FROM event_registrations WHERE volunteer_id = ?')
        .all(req.user.id);
      const regMap = new Map(myRegs.map((r) => [r.event_id, r]));
      return res.json({
        events: events.map((ev) => ({
          ...ev,
          my_registration: regMap.get(ev.id) || null,
        })),
      });
    }

    res.json({ events });
  })
);

router.get(
  '/my/registrations',
  authenticate,
  authorize('volunteer'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const registrations = await db
      .prepare(
        `SELECT er.*, e.title AS event_title, e.event_date, e.event_time, e.location, e.status AS event_status,
                e.description AS event_description, c.title AS campaign_title
         FROM event_registrations er
         JOIN events e ON e.id = er.event_id
         LEFT JOIN campaigns c ON c.id = e.campaign_id
         WHERE er.volunteer_id = ?
         ORDER BY e.event_date DESC`
      )
      .all(req.user.id);

    res.json({ registrations });
  })
);

router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate(eventSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const d = req.validated;
    const info = await db
      .prepare(
        `INSERT INTO events (title, campaign_id, description, event_date, event_time, location, capacity, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanText(d.title),
        d.campaign_id || null,
        cleanText(d.description),
        d.event_date,
        cleanText(d.event_time),
        cleanText(d.location),
        d.capacity,
        d.status,
        req.user.id
      );

    const event = await db.prepare('SELECT * FROM events WHERE id = ?').get(info.lastInsertRowid);
    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'EVENT_CREATED',
      entityType: 'event',
      entityId: event.id,
      details: `Created event "${event.title}" on ${event.event_date}`,
    });
    res.status(201).json({ event });
  })
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(eventSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = await db.prepare('SELECT id FROM events WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Event not found.' });

    const d = req.validated;
    await db
      .prepare(
        `UPDATE events
         SET title = ?, campaign_id = ?, description = ?, event_date = ?, event_time = ?,
             location = ?, capacity = ?, status = ?
         WHERE id = ?`
      )
      .run(
        cleanText(d.title),
        d.campaign_id || null,
        cleanText(d.description),
        d.event_date,
        cleanText(d.event_time),
        cleanText(d.location),
        d.capacity,
        d.status,
        id
      );
    const event = await db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    res.json({ event });
  })
);

router.post(
  '/:id/register',
  authenticate,
  authorize('volunteer'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const eventId = Number(req.params.id);

    const profile = await db
      .prepare('SELECT approval_status FROM volunteer_profiles WHERE user_id = ?')
      .get(req.user.id);
    if (!profile || profile.approval_status !== 'approved') {
      return res.status(403).json({
        error: 'Your volunteer application must be approved by an administrator before registering for drives.',
      });
    }

    const event = await db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    if (event.status !== 'upcoming') {
      return res.status(400).json({ error: 'Registration is only open for upcoming events.' });
    }

    const regRow = await db
      .prepare('SELECT COUNT(*) AS cnt FROM event_registrations WHERE event_id = ?')
      .get(eventId);
    if (Number(regRow.cnt) >= Number(event.capacity)) {
      return res.status(400).json({ error: 'This event has reached volunteer capacity.' });
    }

    const exists = await db
      .prepare('SELECT id FROM event_registrations WHERE event_id = ? AND volunteer_id = ?')
      .get(eventId, req.user.id);
    if (exists) {
      return res.status(409).json({ error: 'You are already registered for this event.' });
    }

    const info = await db
      .prepare(
        `INSERT INTO event_registrations (event_id, volunteer_id, assigned_task, attendance_status)
         VALUES (?, ?, 'General Field Support', 'registered')`
      )
      .run(eventId, req.user.id);

    const registration = await db
      .prepare('SELECT * FROM event_registrations WHERE id = ?')
      .get(info.lastInsertRowid);
    res.status(201).json({ registration });
  })
);

router.get(
  '/:id/roster',
  authenticate,
  authorize('admin', 'staff'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const eventId = Number(req.params.id);
    const event = await db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found.' });

    const roster = await db
      .prepare(
        `SELECT er.*, u.name AS volunteer_name, u.email AS volunteer_email, u.phone AS volunteer_phone,
                vp.skills
         FROM event_registrations er
         JOIN users u ON u.id = er.volunteer_id
         LEFT JOIN volunteer_profiles vp ON vp.user_id = er.volunteer_id
         WHERE er.event_id = ?
         ORDER BY u.name ASC`
      )
      .all(eventId);

    res.json({ event, roster });
  })
);

router.post(
  '/:id/assign',
  authenticate,
  authorize('admin'),
  validate(assignSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const eventId = Number(req.params.id);
    const { volunteer_id, assigned_task } = req.validated;

    const event = await db.prepare('SELECT id, title FROM events WHERE id = ?').get(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found.' });

    const vol = await db
      .prepare(`SELECT id, name FROM users WHERE id = ? AND role = 'volunteer'`)
      .get(volunteer_id);
    if (!vol) return res.status(404).json({ error: 'Volunteer not found.' });

    const existing = await db
      .prepare('SELECT id FROM event_registrations WHERE event_id = ? AND volunteer_id = ?')
      .get(eventId, volunteer_id);

    if (existing) {
      await db
        .prepare(`UPDATE event_registrations SET assigned_task = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(cleanText(assigned_task), existing.id);
    } else {
      await db
        .prepare(
          `INSERT INTO event_registrations (event_id, volunteer_id, assigned_task, attendance_status)
           VALUES (?, ?, ?, 'registered')`
        )
        .run(eventId, volunteer_id, cleanText(assigned_task));
    }

    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'TASK_ASSIGNED',
      entityType: 'event',
      entityId: eventId,
      details: `Assigned ${vol.name} to "${cleanText(assigned_task)}" for ${event.title}`,
    });

    res.json({ message: 'Task assigned successfully.' });
  })
);

router.patch(
  '/registrations/:regId/attendance',
  authenticate,
  authorize('admin', 'staff'),
  validate(attendanceSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const regId = Number(req.params.regId);
    const reg = await db.prepare('SELECT * FROM event_registrations WHERE id = ?').get(regId);
    if (!reg) return res.status(404).json({ error: 'Registration record not found.' });

    const d = req.validated;
    const hoursStatus =
      d.attendance_status === 'present' && d.hours_logged > 0
        ? 'verified'
        : d.hours_logged > 0
        ? 'submitted'
        : 'none';
    let certCode = reg.certificate_code;
    if (d.attendance_status === 'present' && d.hours_logged > 0 && !certCode) {
      certCode = generateCertificateCode();
    }

    await db
      .prepare(
        `UPDATE event_registrations
         SET attendance_status = ?,
             hours_logged = ?,
             hours_status = ?,
             assigned_task = COALESCE(?, assigned_task),
             volunteer_notes = COALESCE(?, volunteer_notes),
             certificate_code = ?,
             marked_by = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(
        d.attendance_status,
        d.hours_logged,
        hoursStatus,
        d.assigned_task ? cleanText(d.assigned_task) : null,
        d.volunteer_notes !== undefined ? cleanText(d.volunteer_notes) : null,
        certCode,
        req.user.id,
        regId
      );

    const updated = await db.prepare('SELECT * FROM event_registrations WHERE id = ?').get(regId);
    await logAudit({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'ATTENDANCE_MARKED',
      entityType: 'event_registration',
      entityId: regId,
      details: `Marked ${d.attendance_status}, ${d.hours_logged} hrs (${hoursStatus})`,
    });

    res.json({ registration: updated });
  })
);

router.patch(
  '/registrations/:regId/log-hours',
  authenticate,
  authorize('volunteer'),
  validate(selfLogHoursSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const regId = Number(req.params.regId);
    const reg = await db.prepare('SELECT * FROM event_registrations WHERE id = ?').get(regId);
    if (!reg) return res.status(404).json({ error: 'Registration not found.' });
    if (reg.volunteer_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only log hours for your own registrations.' });
    }
    if (reg.hours_status === 'verified') {
      return res.status(400).json({ error: 'These hours have already been verified by staff.' });
    }

    await db
      .prepare(
        `UPDATE event_registrations
         SET hours_logged = ?, hours_status = 'submitted', volunteer_notes = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(req.validated.hours_logged, cleanText(req.validated.volunteer_notes), regId);

    const updated = await db.prepare('SELECT * FROM event_registrations WHERE id = ?').get(regId);
    res.json({ registration: updated });
  })
);

router.get(
  '/registrations/:regId/certificate',
  authenticate,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const regId = Number(req.params.regId);
    const row = await db
      .prepare(
        `SELECT er.*, u.name AS volunteer_name, u.email AS volunteer_email,
                e.title AS event_title, e.event_date, e.location,
                c.title AS campaign_title
         FROM event_registrations er
         JOIN users u ON u.id = er.volunteer_id
         JOIN events e ON e.id = er.event_id
         LEFT JOIN campaigns c ON c.id = e.campaign_id
         WHERE er.id = ?`
      )
      .get(regId);

    if (!row) return res.status(404).json({ error: 'Registration record not found.' });
    if (req.user.role === 'donor') {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (req.user.role === 'volunteer' && row.volunteer_id !== req.user.id) {
      return res.status(403).json({ error: 'You are not authorized to download this certificate.' });
    }
    if (!row.certificate_code) {
      return res.status(400).json({
        error: 'Certificate is issued once attendance is marked Present and service hours are verified.',
      });
    }

    res.json({
      org: CONFIG.org,
      certificate: row,
    });
  })
);

export default router;
