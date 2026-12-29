import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { formatINR } from '../lib/format.js';

const BANKS = [
  { code: 'SBI', name: 'State Bank of India', short: 'SBI', color: 'bg-blue-700' },
  { code: 'HDFC', name: 'HDFC Bank', short: 'HDFC', color: 'bg-red-700' },
  { code: 'ICICI', name: 'ICICI Bank', short: 'ICICI', color: 'bg-orange-600' },
  { code: 'AXIS', name: 'Axis Bank', short: 'AXIS', color: 'bg-rose-800' },
  { code: 'KOTAK', name: 'Kotak Mahindra', short: 'KMB', color: 'bg-red-600' },
  { code: 'PNB', name: 'Punjab National', short: 'PNB', color: 'bg-amber-700' },
];

const WALLETS = ['Paytm Wallet', 'Amazon Pay', 'Mobikwik', 'Freecharge'];

function formatCardNumber(val) {
  return val
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

function formatExpiry(val) {
  const digits = val.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

function detectCardBrand(num) {
  const d = num.replace(/\D/g, '');
  if (d.startsWith('4')) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^(60|65|81|82)/.test(d)) return 'RuPay';
  return 'Card';
}

function generatePaymentId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = 'pay_';
  for (let i = 0; i < 14; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/**
 * Deterministic decorative QR SVG for UPI checkout preview (not a live bank QR).
 */
function DemoQrSvg() {
  const cells = [];
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 11; c++) {
      const inCorner =
        (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
      const fill = inCorner || ((r * 7 + c * 13 + r * c) % 3 === 0);
      if (fill) cells.push(<rect key={`${r}-${c}`} x={c * 8 + 6} y={r * 8 + 6} width="7" height="7" rx="1" fill="#072654" />);
    }
  }
  return (
    <svg viewBox="0 0 100 100" className="h-28 w-28 rounded-xl border border-slate-200 bg-white p-1" aria-label="Test UPI QR preview">
      {cells}
      <rect x="38" y="38" width="24" height="24" rx="5" fill="#134E4A" />
      <text x="50" y="54" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="bold" fontFamily="sans-serif">
        UPI
      </text>
    </svg>
  );
}

export default function RazorpayCheckoutModal({ order, onClose, onVerified }) {
  const [tab, setTab] = useState('upi'); // 'upi' | 'card' | 'netbanking' | 'wallet'
  const [upiId, setUpiId] = useState('donor@okaxis');
  const [upiApp, setUpiApp] = useState('GPay');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [bank, setBank] = useState('HDFC');
  const [wallet, setWallet] = useState('Paytm Wallet');
  const [stage, setStage] = useState('select'); // 'select' | 'processing' | 'success' | 'failed'
  const [simulateOutcome, setSimulateOutcome] = useState('success');
  const [error, setError] = useState('');
  const [verifiedRes, setVerifiedRes] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(600);

  useEffect(() => {
    if (!order) return;
    setStage('select');
    setError('');
    setVerifiedRes(null);
    setCardName(order.prefill?.name || '');
    setSecondsLeft(600);
  }, [order]);

  useEffect(() => {
    if (!order || stage !== 'select') return;
    const t = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [order, stage]);

  if (!order) return null;

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const fillTestCard = () => {
    setCardNumber('4111 1111 1111 1111');
    setCardExpiry('12/28');
    setCardCvv('123');
    setCardName(order.prefill?.name || 'Test Donor');
    setError('');
  };

  const handlePay = async (e) => {
    e.preventDefault();
    setError('');

    let dbPaymentMethod = 'UPI';
    let paymentDetail = '';

    if (tab === 'upi') {
      if (!/^[\w.-]+@[\w.-]+$/.test(upiId.trim())) {
        setError('Please enter a valid UPI ID (e.g., name@okaxis or name@ybl).');
        return;
      }
      dbPaymentMethod = 'UPI';
      paymentDetail = `${upiApp} (${upiId.trim()})`;
    } else if (tab === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13) {
        setError('Please enter a valid card number (or click "Fill Test Card").');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
        setError('Enter expiry as MM/YY.');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvv)) {
        setError('Enter a valid 3 or 4 digit CVV.');
        return;
      }
      dbPaymentMethod = 'Card';
      paymentDetail = `${detectCardBrand(digits)} •••• ${digits.slice(-4)}`;
    } else if (tab === 'netbanking') {
      const chosen = BANKS.find((b) => b.code === bank);
      dbPaymentMethod = 'Net Banking';
      paymentDetail = `${chosen?.name || bank} NetBanking`;
    } else {
      dbPaymentMethod = 'Bank Transfer';
      paymentDetail = wallet;
    }

    setStage('processing');

    // Simulate bank / gateway authorization latency
    await new Promise((r) => setTimeout(r, 1200));

    if (simulateOutcome === 'failed') {
      setStage('failed');
      setError('Payment declined by issuer bank (simulated failure). No amount was deducted.');
      return;
    }

    try {
      const paymentId = generatePaymentId();
      const res = await apiFetch('/payments/verify', {
        method: 'POST',
        body: {
          order_id: order.orderId,
          payment_id: paymentId,
          order_token: order.orderToken,
          payment_method: dbPaymentMethod,
          payment_detail: paymentDetail,
        },
      });
      setVerifiedRes(res);
      setStage('success');
      setTimeout(() => {
        onVerified?.(res);
      }, 950);
    } catch (err) {
      setStage('failed');
      setError(err.message || 'Payment verification failed.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Secure Payment Checkout"
    >
      <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/10">
        {/* Razorpay-style Navy Header */}
        <div className="relative bg-gradient-to-r from-[#072654] via-[#0B3B6E] to-[#134E4A] px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-sm font-extrabold text-[#072654] shadow">
                VTS
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold tracking-tight">{order.org?.name || 'VTS NGO'}</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-100 ring-1 ring-emerald-300/30">
                    <ShieldCheck className="h-3 w-3" /> Trusted Business
                  </span>
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-900">
                    Test Mode
                  </span>
                </div>
                <p className="mt-0.5 max-w-xs truncate text-xs text-blue-100/90">
                  {order.campaignTitle || 'General NGO Fund'}
                </p>
              </div>
            </div>

            <div className="text-right">
              <p className="text-xl font-bold tracking-tight">{formatINR(order.amount)}</p>
              <p className="text-[10px] text-blue-100/80">Expires in {mm}:{ss}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={stage === 'processing'}
            className="absolute right-2.5 top-2.5 rounded-lg p-1 text-white/75 hover:bg-white/15 hover:text-white disabled:opacity-40"
            aria-label="Close payment checkout"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Contact Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2 text-[11px] text-slate-600">
          <span>
            Paying as <strong className="text-slate-900">{order.prefill?.name}</strong>
            {order.prefill?.contact ? ` • ${order.prefill.contact}` : ''}
            {order.prefill?.email ? ` • ${order.prefill.email}` : ''}
          </span>
          <span className="font-mono text-[10px] text-slate-500">{order.orderId}</span>
        </div>

        {/* Body */}
        {stage === 'processing' ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Loader2 className="h-12 w-12 animate-spin text-[#0B3B6E]" />
            <h4 className="mt-4 text-lg font-bold text-slate-900">Processing your payment...</h4>
            <p className="mt-1 text-xs text-slate-500">
              Verifying {formatINR(order.amount)} with your bank &amp; generating signed order receipt.
            </p>
            <p className="mt-3 font-mono text-[11px] text-slate-400">Order: {order.orderId}</p>
          </div>
        ) : stage === 'success' ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 ring-8 ring-emerald-50">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h4 className="mt-4 text-xl font-bold text-slate-900">Payment Successful!</h4>
            <p className="mt-1 text-sm font-semibold text-emerald-700">
              {formatINR(order.amount)} received by {order.org?.name || 'VTS NGO'}
            </p>
            {verifiedRes?.donation && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                <p>
                  Payment ID:{' '}
                  <strong className="font-mono text-slate-900">
                    {verifiedRes.donation.payment_gateway_id}
                  </strong>
                </p>
                <p className="mt-0.5">
                  Order ID:{' '}
                  <strong className="font-mono text-slate-900">
                    {verifiedRes.donation.payment_order_id}
                  </strong>
                </p>
              </div>
            )}
            <p className="mt-3 text-xs text-slate-500">Opening your automated 80G tax receipt...</p>
          </div>
        ) : stage === 'failed' ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600 ring-8 ring-rose-50">
              <AlertCircle className="h-9 w-9" />
            </div>
            <h4 className="mt-4 text-xl font-bold text-slate-900">Payment Failed</h4>
            <p className="mt-1 max-w-sm text-sm text-slate-600">{error}</p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setStage('select');
                  setSimulateOutcome('success');
                  setError('');
                }}
                className="rounded-xl bg-[#0B3B6E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#072654]"
              >
                Retry Payment
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePay} className="grid sm:grid-cols-12">
            {/* Sidebar Methods */}
            <aside className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 p-2 sm:col-span-4 sm:flex-col sm:border-b-0 sm:border-r sm:p-3">
              {[
                { id: 'upi', label: 'UPI / QR', sub: 'GPay, PhonePe, Paytm', icon: Smartphone },
                { id: 'card', label: 'Card', sub: 'Visa, Mastercard, RuPay', icon: CreditCard },
                { id: 'netbanking', label: 'Netbanking', sub: 'All Indian banks', icon: Building2 },
                { id: 'wallet', label: 'Wallet', sub: 'Paytm, Amazon Pay', icon: Wallet },
              ].map((m) => {
                const Icon = m.icon;
                const active = tab === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setTab(m.id);
                      setError('');
                    }}
                    className={`flex min-w-[120px] items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all sm:min-w-0 ${
                      active
                        ? 'bg-white text-[#072654] shadow-sm ring-1 ring-blue-200'
                        : 'text-slate-600 hover:bg-white/70'
                    }`}
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-[#0B3B6E]' : 'text-slate-400'}`} />
                    <div>
                      <p className="text-xs font-bold leading-tight">{m.label}</p>
                      <p className="hidden text-[10px] text-slate-500 sm:block">{m.sub}</p>
                    </div>
                  </button>
                );
              })}
            </aside>

            {/* Active Method Details */}
            <div className="p-5 sm:col-span-8">
              {error && (
                <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {error}
                </div>
              )}

              {tab === 'upi' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <DemoQrSvg />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900">Scan with any UPI App</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Test-mode QR preview. Select an app or enter your UPI ID below.
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {['GPay', 'PhonePe', 'Paytm', 'BHIM'].map((app) => (
                          <button
                            key={app}
                            type="button"
                            onClick={() => setUpiApp(app)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                              upiApp === app
                                ? 'border-[#0B3B6E] bg-[#0B3B6E] text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                            }`}
                          >
                            {app}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="rzp-upi" className="mb-1 block text-xs font-semibold text-slate-700">
                      Or pay using UPI ID
                    </label>
                    <input
                      id="rzp-upi"
                      type="text"
                      className="input-field"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                    />
                  </div>
                </div>
              )}

              {tab === 'card' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-800">Enter Card Details</p>
                    <button
                      type="button"
                      onClick={fillTestCard}
                      className="text-[11px] font-semibold text-[#0B3B6E] hover:underline"
                    >
                      Fill Test Card
                    </button>
                  </div>
                  <div>
                    <label htmlFor="rzp-card-num" className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Card Number ({detectCardBrand(cardNumber)})
                    </label>
                    <input
                      id="rzp-card-num"
                      type="text"
                      inputMode="numeric"
                      className="input-field font-mono"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      placeholder="4111 1111 1111 1111"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="rzp-expiry" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Expiry (MM/YY)
                      </label>
                      <input
                        id="rzp-expiry"
                        type="text"
                        inputMode="numeric"
                        className="input-field font-mono"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                        placeholder="12/28"
                      />
                    </div>
                    <div>
                      <label htmlFor="rzp-cvv" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        CVV
                      </label>
                      <input
                        id="rzp-cvv"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        className="input-field font-mono"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="123"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="rzp-holder" className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Name on Card
                    </label>
                    <input
                      id="rzp-holder"
                      type="text"
                      className="input-field"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder="Cardholder name"
                    />
                  </div>
                </div>
              )}

              {tab === 'netbanking' && (
                <div className="space-y-3">
                  <p className="text-xs font-bold text-slate-800">Select Popular Bank</p>
                  <div className="grid grid-cols-2 gap-2">
                    {BANKS.map((b) => (
                      <button
                        key={b.code}
                        type="button"
                        onClick={() => setBank(b.code)}
                        className={`flex items-center gap-2 rounded-xl border p-2.5 text-left transition-all ${
                          bank === b.code
                            ? 'border-[#0B3B6E] bg-blue-50 ring-1 ring-[#0B3B6E]'
                            : 'border-slate-200 bg-white hover:border-blue-300'
                        }`}
                      >
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[9px] font-bold text-white ${b.color}`}>
                          {b.short}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-800">{b.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'wallet' && (
                <div className="space-y-3">
                  <p className="text-xs font-bold text-slate-800">Choose Wallet / Transfer</p>
                  <div className="space-y-2">
                    {WALLETS.map((w) => (
                      <label
                        key={w}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                          wallet === w
                            ? 'border-[#0B3B6E] bg-blue-50 text-[#072654]'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <span>{w}</span>
                        <input
                          type="radio"
                          name="wallet"
                          checked={wallet === w}
                          onChange={() => setWallet(w)}
                          className="accent-[#0B3B6E]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Test Mode Outcome Toggle */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                <span className="font-semibold">Test Simulation:</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSimulateOutcome('success')}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      simulateOutcome === 'success'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-amber-200'
                    }`}
                  >
                    Success
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulateOutcome('failed')}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      simulateOutcome === 'failed'
                        ? 'bg-rose-600 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-amber-200'
                    }`}
                  >
                    Simulate Fail
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#072654] to-[#134E4A] py-3 text-sm font-bold text-white shadow-md transition-all hover:opacity-95"
              >
                Pay {formatINR(order.amount)} Now
              </button>

              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
                <Lock className="h-3 w-3" /> Secured HMAC-SHA256 Checkout • Test Gateway (set RAZORPAY keys for live charges)
              </p>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
