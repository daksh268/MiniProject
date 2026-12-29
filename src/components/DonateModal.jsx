import React, { useEffect, useState } from 'react';
import { Heart, Lock, Minus, Plus, ShieldCheck } from 'lucide-react';
import Modal from './Modal.jsx';
import RazorpayCheckoutModal from './RazorpayCheckoutModal.jsx';
import { apiFetch } from '../lib/api.js';
import { formatINR } from '../lib/format.js';

const PRESET_AMOUNTS = [500, 1500, 5000, 10000, 25000];

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function DonateModal({ open, onClose, campaigns = [], initialCampaignId = '', onSuccess }) {
  const [campaignId, setCampaignId] = useState(initialCampaignId ? String(initialCampaignId) : '');
  const [amount, setAmount] = useState('1500');
  const [unitQtyInput, setUnitQtyInput] = useState('');
  const [donationType, setDonationType] = useState('one-time');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [note, setNote] = useState('');
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setCampaignId(initialCampaignId ? String(initialCampaignId) : '');
      setUnitQtyInput('');
      setError('');
    }
  }, [open, initialCampaignId]);

  const activeCampaigns = campaigns.filter((c) => c.status === 'active');
  const selectedCampaign = activeCampaigns.find((c) => String(c.id) === String(campaignId));
  const unitCost = Number(selectedCampaign?.unit_cost || 0);
  const unitLabel = selectedCampaign?.unit_label || 'one-time meal or work';
  const fundedUnits = unitCost > 0 ? Math.floor(Number(amount || 0) / unitCost) : 0;

  const setQuantity = (nextQty) => {
    if (unitCost <= 0) return;
    if (nextQty === '' || nextQty === null) {
      setUnitQtyInput('');
      return;
    }
    const parsed = Math.max(0, Math.floor(Number(nextQty)));
    if (!Number.isFinite(parsed)) return;
    setUnitQtyInput(parsed === 0 ? '' : String(parsed));
    if (parsed > 0) {
      setAmount(String(parsed * unitCost));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 10) {
      setError('Please enter a valid donation amount (minimum ₹10).');
      return;
    }

    setSubmitting(true);
    try {
      const order = await apiFetch('/payments/create-order', {
        method: 'POST',
        body: {
          campaign_id: campaignId ? Number(campaignId) : null,
          amount: numAmount,
          donation_type: donationType,
          is_anonymous: isAnonymous,
          note,
        },
      });

      if (order.mode === 'razorpay_live') {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay Checkout. Please check your internet connection.');
        }
        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency,
          name: order.org?.name || 'VTS NGO',
          description: order.campaignTitle,
          order_id: order.orderId,
          prefill: order.prefill,
          theme: { color: '#134E4A' },
          handler: async (response) => {
            try {
              const verified = await apiFetch('/payments/verify', {
                method: 'POST',
                body: {
                  order_id: response.razorpay_order_id,
                  payment_id: response.razorpay_payment_id,
                  signature: response.razorpay_signature,
                  order_token: order.orderToken,
                  payment_method: 'UPI',
                },
              });
              onSuccess?.(verified);
              onClose?.();
            } catch (err) {
              setError(err.message);
            }
          },
          modal: {
            ondismiss: () => setError('Payment cancelled before completion.'),
          },
        });
        rzp.open();
      } else {
        // Launch Razorpay-style Test Checkout sheet
        setCheckoutOrder(order);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        open={open && !checkoutOrder}
        onClose={onClose}
        title="Make a Tax-Deductible Donation"
        subtitle="Proceed to secure Razorpay-style checkout (UPI, Card, NetBanking, Wallet) for instant 80G receipt."
        size="md"
      >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label className="label-text">Fund Allocation</label>
          <select
            className="input-field"
            value={campaignId}
            onChange={(e) => {
              setUnitQtyInput('');
              setCampaignId(e.target.value);
            }}
          >
            <option value="">General NGO Fund (Where Needed Most)</option>
            {activeCampaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.category})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label-text">Donation Frequency</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'one-time', label: 'One-Time' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'quarterly', label: 'Quarterly' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDonationType(opt.id)}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-all ${
                  donationType === opt.id
                    ? 'border-brand-700 bg-brand-700 text-white'
                    : 'border-line bg-white text-ink hover:border-brand-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="label-text">Amount (INR ₹)</label>
          {unitCost > 0 && (
            <div className="mb-3 rounded-xl border border-warm-200 bg-warm-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-warm-700">
                    Quick Sponsor ({formatINR(unitCost)} / {unitLabel})
                  </p>
                  <p className="text-[11px] text-muted">Choose how many {unitLabel}s to fund</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Decrease number of ${unitLabel}s`}
                    onClick={() => setQuantity(Math.max(1, (fundedUnits || 1) - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-warm-200 bg-white text-warm-700 transition-colors hover:bg-warm-100"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    id="quick-sponsor-qty"
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    aria-label={`Number of ${unitLabel}s`}
                    className="h-8 w-20 rounded-lg border border-warm-300 bg-white px-2 text-center text-sm font-bold text-ink focus:border-warm-500 focus:outline-none focus:ring-2 focus:ring-warm-400/25"
                    value={unitQtyInput !== '' ? unitQtyInput : fundedUnits > 0 ? String(fundedUnits) : ''}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="Qty"
                  />
                  <button
                    type="button"
                    aria-label={`Increase number of ${unitLabel}s`}
                    onClick={() => setQuantity((fundedUnits || 0) + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-warm-200 bg-white text-warm-700 transition-colors hover:bg-warm-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[1, 5, 10, 25].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setQuantity(qty)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      Number(amount) === qty * unitCost
                        ? 'border-warm-600 bg-warm-500 text-white'
                        : 'border-warm-200 bg-white text-warm-700 hover:bg-warm-100'
                    }`}
                  >
                    {qty}× ({formatINR(qty * unitCost)})
                  </button>
                ))}
              </div>
              {fundedUnits > 0 && (
                <p className="mt-2 text-[11px] text-ink">
                  Your gift funds approximately <strong>{fundedUnits.toLocaleString('en-IN')} {unitLabel}{fundedUnits === 1 ? '' : 's'}</strong> ({formatINR(fundedUnits * unitCost)}).
                </p>
              )}
            </div>
          )}
          <div className="mb-2 flex flex-wrap gap-2">
            {PRESET_AMOUNTS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setUnitQtyInput('');
                  setAmount(String(preset));
                }}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                  Number(amount) === preset
                    ? 'border-warm-500 bg-warm-50 text-warm-700'
                    : 'border-line bg-canvas text-muted hover:text-ink'
                }`}
              >
                {formatINR(preset)}
              </button>
            ))}
          </div>
          <input
            type="number"
            min="10"
            step="1"
            required
            className="input-field font-semibold"
            value={amount}
            onChange={(e) => {
              setUnitQtyInput('');
              setAmount(e.target.value);
            }}
            placeholder="Enter custom amount"
          />
        </div>

        <div>
          <label className="label-text">Optional Dedication / Note</label>
          <input
            type="text"
            maxLength={350}
            className="input-field"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Supporting school kits in Satara"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={isAnonymous}
            onChange={(e) => setIsAnonymous(e.target.checked)}
            className="h-4 w-4 rounded border-line text-brand-700 focus:ring-brand-600"
          />
          <span>Hide my name on the public supporters list (anonymous donation)</span>
        </label>

        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            Supports <strong>UPI / QR, Debit &amp; Credit Cards, Netbanking &amp; Wallets</strong> via HMAC-verified checkout. Confirmed donations lock permanently in the immutable ledger.
          </span>
        </div>

        <button type="submit" disabled={submitting} className="btn-warm w-full py-3 text-sm">
          <Heart className="h-4 w-4" />
          {submitting ? 'Preparing Checkout...' : `Proceed to Pay ${formatINR(Number(amount || 0))}`}
        </button>

        <p className="flex items-center justify-center gap-1 text-[11px] text-muted">
          <Lock className="h-3 w-3" /> Razorpay-Compatible Checkout • Instant automated 80G receipt
        </p>
      </form>
    </Modal>

    <RazorpayCheckoutModal
      order={checkoutOrder}
      onClose={() => setCheckoutOrder(null)}
      onVerified={(res) => {
        setCheckoutOrder(null);
        onSuccess?.(res);
        onClose?.();
      }}
    />
    </>
  );
}
