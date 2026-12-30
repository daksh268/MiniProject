import crypto from 'node:crypto';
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
import { asyncHandler, cleanText, validate, z } from '../middleware/validate.js';

const router = express.Router();

const createOrderSchema = z.object({
  campaign_id: z.coerce.number().int().positive().nullable().optional(),
  amount: z.coerce.number().min(10, 'Minimum donation amount is ₹10').max(10000000),
  donation_type: z.enum(['one-time', 'monthly', 'quarterly']),
  is_anonymous: z.boolean().optional().default(false),
  note: z.string().max(400).optional().default(''),
});

const verifyPaymentSchema = z.object({
  order_id: z.string().min(6).max(120),
  payment_id: z.string().min(6).max(120),
  signature: z.string().max(256).optional().default(''),
  order_token: z.string().max(2000).optional().default(''),
  payment_method: z.enum(['UPI', 'Card', 'Net Banking', 'Bank Transfer']).default('UPI'),
  payment_detail: z.string().max(120).optional().default(''),
  // Used only in live Razorpay mode when order_token isn't passed
  campaign_id: z.coerce.number().int().positive().nullable().optional(),
  amount: z.coerce.number().min(10).max(10000000).optional(),
  donation_type: z.enum(['one-time', 'monthly', 'quarterly']).optional(),
  is_anonymous: z.boolean().optional(),
  note: z.string().max(400).optional(),
});

function isLiveRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function signOrderToken(payload) {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', CONFIG.jwtSecret)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifyOrderToken(token) {
  const [data, sig] = String(token || '').split('.');
  if (!data || !sig) return null;
  const expected = crypto
    .createHmac('sha256', CONFIG.jwtSecret)
    .update(data)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (Date.now() > Number(parsed.exp || 0)) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Create a Razorpay order (live via Razorpay REST API when keys are set, otherwise HMAC-signed sandbox order)
router.post(
  '/create-order',
  authenticate,
  authorize('donor', 'admin'),
  validate(createOrderSchema),
  asyncHandler(async (req, res) => {
    const d = req.validated;
    const campaignId = d.campaign_id ? Number(d.campaign_id) : null;
    const db = getDb();

    let campaignTitle = 'General NGO Fund';
    if (campaignId !== null) {
      const campaign = await db
        .prepare('SELECT id, title, status FROM campaigns WHERE id = ?')
        .get(campaignId);
      if (!campaign) {
        return res.status(404).json({ error: 'Selected campaign not found.' });
      }
      if (campaign.status !== 'active') {
        return res.status(400).json({
          error: `Campaign "${campaign.title}" is currently ${campaign.status} and not accepting donations.`,
        });
      }
      campaignTitle = campaign.title;
    }

    const amountPaise = Math.round(d.amount * 100);
    const receiptRef = `vts_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

    const meta = {
      donor_id: req.user.id,
      campaign_id: campaignId,
      campaign_title: campaignTitle,
      amount: d.amount,
      amount_paise: amountPaise,
      donation_type: d.donation_type,
      is_anonymous: d.is_anonymous ? 1 : 0,
      note: cleanText(d.note),
      exp: Date.now() + 20 * 60 * 1000, // 20-min checkout expiry
    };

    if (isLiveRazorpayConfigured()) {
      try {
        const keyId = process.env.RAZORPAY_KEY_ID;
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt: receiptRef,
            notes: {
              campaign_id: campaignId ? String(campaignId) : 'general',
              donor_id: String(req.user.id),
              donation_type: d.donation_type,
            },
          }),
        });

        const rzpOrder = await rzpResp.json();
        if (!rzpResp.ok || !rzpOrder?.id) {
          console.error('Razorpay order creation failed:', rzpOrder);
          return res.status(502).json({
            error: rzpOrder?.error?.description || 'Failed to create Razorpay order.',
          });
        }

        const orderToken = signOrderToken({ ...meta, order_id: rzpOrder.id, mode: 'razorpay_live' });
        return res.json({
          mode: 'razorpay_live',
          keyId,
          orderId: rzpOrder.id,
          orderToken,
          amount: d.amount,
          amountPaise,
          currency: 'INR',
          receiptRef,
          campaignTitle,
          org: CONFIG.org,
          prefill: {
            name: req.user.name,
            email: req.user.email?.endsWith('@mobile.vtsngo.local') ? '' : req.user.email,
            contact: req.user.phone || '',
          },
        });
      } catch (err) {
        console.error('Razorpay API error:', err.message);
        return res.status(502).json({ error: 'Unable to reach Razorpay payment gateway.' });
      }
    }

    // Razorpay-compatible Sandbox / Test Mode (HMAC-signed order token prevents tampering!)
    const orderId = `order_VTS${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const orderToken = signOrderToken({ ...meta, order_id: orderId, mode: 'razorpay_sandbox' });

    res.json({
      mode: 'razorpay_sandbox',
      orderId,
      orderToken,
      amount: d.amount,
      amountPaise,
      currency: 'INR',
      receiptRef,
      campaignTitle,
      org: CONFIG.org,
      prefill: {
        name: req.user.name,
        email: req.user.email?.endsWith('@mobile.vtsngo.local') ? '' : req.user.email,
        contact: req.user.phone || '',
      },
    });
  })
);

// Verify payment signature and commit confirmed donation to the immutable ledger
router.post(
  '/verify',
  authenticate,
  authorize('donor', 'admin'),
  validate(verifyPaymentSchema),
  asyncHandler(async (req, res) => {
    const d = req.validated;
    const verifiedOrder = verifyOrderToken(d.order_token);
    if (!verifiedOrder) {
      return res.status(400).json({ error: 'Invalid or expired payment order. Please try again.' });
    }
    if (verifiedOrder.order_id !== d.order_id) {
      return res.status(400).json({ error: 'Payment order ID mismatch.' });
    }
    if (verifiedOrder.donor_id !== req.user.id) {
      return res.status(403).json({ error: 'This payment order belongs to a different account.' });
    }

    // Verify Razorpay HMAC-SHA256 signature in live mode
    if (verifiedOrder.mode === 'razorpay_live') {
      if (!isLiveRazorpayConfigured()) {
        return res.status(503).json({ error: 'Razorpay credentials are no longer configured.' });
      }
      const expectedSig = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${d.order_id}|${d.payment_id}`)
        .digest('hex');

      const a = Buffer.from(d.signature || '', 'utf8');
      const b = Buffer.from(expectedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(400).json({ error: 'Razorpay signature verification failed.' });
      }
    } else if (!/^pay_[A-Za-z0-9]+$/.test(d.payment_id)) {
      return res.status(400).json({ error: 'Invalid payment reference ID.' });
    }

    try {
      const created = await withTransaction(async (tx) => {
        // Replay / duplicate payment protection
        const existing = await tx
          .prepare('SELECT id FROM donations WHERE payment_order_id = ?')
          .get(d.order_id);
        if (existing) {
          const err = new Error('This payment order has already been confirmed and recorded.');
          err.status = 409;
          throw err;
        }

        const campaignId = verifiedOrder.campaign_id ? Number(verifiedOrder.campaign_id) : null;
        if (campaignId !== null) {
          const campaign = await tx
            .prepare('SELECT id, title, status FROM campaigns WHERE id = ?')
            .get(campaignId);
          if (!campaign || campaign.status !== 'active') {
            const err = new Error('Selected campaign is no longer accepting donations.');
            err.status = 400;
            throw err;
          }
        }

        const transactionId = generateTransactionId();
        const receiptNumber = await generateReceiptNumber(tx);
        const combinedNote = [
          verifiedOrder.note,
          d.payment_detail ? `Paid via ${cleanText(d.payment_detail)}` : '',
        ]
          .filter(Boolean)
          .join(' • ');

        const info = await tx
          .prepare(
            `INSERT INTO donations (
              transaction_id, receipt_number, donor_id, campaign_id,
              amount, donation_type, payment_method, is_anonymous, note, status,
              payment_order_id, payment_gateway_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`
          )
          .run(
            transactionId,
            receiptNumber,
            req.user.id,
            campaignId,
            Number(verifiedOrder.amount),
            verifiedOrder.donation_type,
            d.payment_method,
            verifiedOrder.is_anonymous ? 1 : 0,
            combinedNote,
            d.order_id,
            d.payment_id
          );

        if (campaignId !== null) {
          await tx
            .prepare(
              `UPDATE campaigns SET raised_amount = raised_amount + ?, updated_at = datetime('now') WHERE id = ?`
            )
            .run(Number(verifiedOrder.amount), campaignId);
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
        action: 'PAYMENT_VERIFIED',
        entityType: 'donation',
        entityId: created.transaction_id,
        details: `Verified ${verifiedOrder.mode} payment ${d.payment_id} (${d.order_id}) for ₹${created.amount}`,
      });

      res.status(201).json({
        donation: created,
        receipt: {
          org: CONFIG.org,
          donation: created,
        },
      });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Unable to verify payment.' });
    }
  })
);

export default router;
