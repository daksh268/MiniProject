import React from 'react';
import { Download, Printer, ShieldCheck, X } from 'lucide-react';
import { formatDateTime, formatINR, numberToWordsINR } from '../lib/format.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function ReceiptModal({ receipt, onClose }) {
  if (!receipt) return null;
  const { org, donation } = receipt;

  const handleDownloadHtml = () => {
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Donation Receipt ${escapeHtml(donation.receipt_number)}</title>
<style>
  body { font-family: Georgia, serif; background: #fafaf7; color: #17211f; padding: 32px; }
  .sheet { max-width: 720px; margin: 0 auto; background: #fff; border: 2px solid #134e4a; padding: 36px; border-radius: 12px; }
  .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #e5e3db; padding-bottom: 18px; }
  .org { font-size: 24px; color: #134e4a; margin: 0; }
  .meta { font-family: Arial, sans-serif; font-size: 12px; color: #5a6764; margin-top: 4px; }
  .badge { background: #eef7f6; color: #134e4a; border: 1px solid #aad5cf; padding: 6px 12px; border-radius: 999px; font-family: Arial, sans-serif; font-size: 11px; font-weight: bold; }
  table { width: 100%; border-collapse: collapse; margin-top: 24px; font-family: Arial, sans-serif; font-size: 13px; }
  td { padding: 10px 8px; border-bottom: 1px solid #eee; }
  td.lbl { color: #5a6764; width: 38%; font-weight: bold; }
  .amt-box { margin-top: 24px; background: #eef7f6; border: 1px solid #aad5cf; border-radius: 10px; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
  .amt { font-size: 26px; font-weight: bold; color: #134e4a; }
  .foot { margin-top: 28px; font-family: Arial, sans-serif; font-size: 11px; color: #5a6764; border-top: 1px dashed #ccc; padding-top: 14px; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="hdr">
      <div>
        <h1 class="org">${escapeHtml(org.name)}</h1>
        <div class="meta">${escapeHtml(org.address)}</div>
        <div class="meta">Reg No: ${escapeHtml(org.regNo)} • 80G Tax Ref: ${escapeHtml(org.taxExemptionNo)}</div>
      </div>
      <div><span class="badge">OFFICIAL 80G RECEIPT</span></div>
    </div>
    <table>
      <tr><td class="lbl">Receipt Number</td><td>${escapeHtml(donation.receipt_number)}</td></tr>
      <tr><td class="lbl">Unique Transaction ID</td><td>${escapeHtml(donation.transaction_id)}</td></tr>
      <tr><td class="lbl">Date &amp; Time</td><td>${escapeHtml(formatDateTime(donation.created_at))}</td></tr>
      <tr><td class="lbl">Received From</td><td>${escapeHtml(donation.donor_name)} (${escapeHtml(donation.donor_email)})</td></tr>
      <tr><td class="lbl">Fund / Campaign</td><td>${escapeHtml(donation.campaign_title || 'General NGO Fund')}</td></tr>
      <tr><td class="lbl">Donation Type</td><td style="text-transform:capitalize">${escapeHtml(donation.donation_type)}</td></tr>
      <tr><td class="lbl">Payment Mode</td><td>${escapeHtml(donation.payment_method)}</td></tr>
      <tr><td class="lbl">Status</td><td>CONFIRMED (Immutable Ledger Entry)</td></tr>
    </table>
    <div class="amt-box">
      <div>
        <div class="meta" style="font-weight:bold;text-transform:uppercase;">Amount Received</div>
        <div class="meta">${escapeHtml(numberToWordsINR(donation.amount))}</div>
      </div>
      <div class="amt">${escapeHtml(formatINR(donation.amount))}</div>
    </div>
    <div class="foot">
      This is a computer-generated tax-deductible receipt eligible under Section 80G (${escapeHtml(org.taxExemptionNo)}). Verified by ${escapeHtml(org.name)} • ${escapeHtml(org.email)}.
    </div>
  </div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${donation.receipt_number}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-brand-900/50 p-4 backdrop-blur-[2px]">
      <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-line bg-white shadow-2xl print-surface">
        <div className="flex items-center justify-between border-b border-line bg-canvas px-6 py-3.5 no-print">
          <h3 className="font-display text-base font-semibold text-ink">
            Automated Tax-Deductible Receipt
          </h3>
          <div className="flex items-center gap-2">
            <button onClick={handleDownloadHtml} className="btn-secondary !py-1.5 !px-3 text-xs">
              <Download className="h-3.5 w-3.5" /> Download
            </button>
            <button onClick={() => window.print()} className="btn-primary !py-1.5 !px-3 text-xs">
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
            <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-stone-200/70">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="rounded-2xl border-2 border-brand-700/80 p-6 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-brand-900">{org.name}</h2>
                <p className="mt-1 text-xs text-muted">{org.address}</p>
                <p className="mt-0.5 text-xs text-muted">
                  Reg: <strong className="text-ink">{org.regNo}</strong> • 80G Exemption:{' '}
                  <strong className="text-ink">{org.taxExemptionNo}</strong>
                </p>
              </div>
              <div className="rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-right">
                <p className="text-[10px] font-bold uppercase tracking-widest text-brand-700">
                  Official Donation Receipt
                </p>
                <p className="font-mono text-sm font-bold text-brand-900">{donation.receipt_number}</p>
              </div>
            </div>

            <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-canvas p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Transaction ID
                </p>
                <p className="mt-0.5 font-mono font-semibold text-ink">{donation.transaction_id}</p>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Confirmed Date
                </p>
                <p className="mt-0.5 font-semibold text-ink">{formatDateTime(donation.created_at)}</p>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Donor Name
                </p>
                <p className="mt-0.5 font-semibold text-ink">{donation.donor_name}</p>
                <p className="text-xs text-muted">{donation.donor_email}</p>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Fund / Campaign
                </p>
                <p className="mt-0.5 font-semibold text-ink">
                  {donation.campaign_title || 'General NGO Fund'}
                </p>
                <p className="text-xs capitalize text-muted">
                  {donation.donation_type} • {donation.payment_method}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-200 bg-brand-50 p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                  Total Contribution Received
                </p>
                <p className="mt-0.5 text-xs text-brand-900/80">
                  {numberToWordsINR(donation.amount)}
                </p>
              </div>
              <p className="font-display text-3xl font-bold text-brand-900">
                {formatINR(donation.amount)}
              </p>
            </div>

            {donation.note && (
              <p className="mt-4 text-xs italic text-muted">
                Donor Note: &ldquo;{donation.note}&rdquo;
              </p>
            )}

            {(donation.payment_order_id || donation.payment_gateway_id) && (
              <div className="mt-4 flex flex-wrap gap-4 rounded-xl bg-canvas px-4 py-2.5 text-[11px] text-muted">
                {donation.payment_order_id && (
                  <span>
                    Gateway Order ID: <strong className="font-mono text-ink">{donation.payment_order_id}</strong>
                  </span>
                )}
                {donation.payment_gateway_id && (
                  <span>
                    Payment ID: <strong className="font-mono text-ink">{donation.payment_gateway_id}</strong>
                  </span>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-line pt-4 text-[11px] text-muted">
              <div className="flex items-center gap-1.5 font-medium text-emerald-800">
                <ShieldCheck className="h-4 w-4" />
                Verified &amp; locked in immutable ledger
              </div>
              <span>
                Tax queries: {org.email} • {org.phone}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
