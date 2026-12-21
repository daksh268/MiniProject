import React, { useEffect, useState } from 'react';
import { Download, Lock, Search } from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import Badge from '../../components/Badge.jsx';
import ReceiptModal from '../../components/ReceiptModal.jsx';
import { apiFetch, downloadFile } from '../../lib/api.js';
import { formatDateTime, formatINR } from '../../lib/format.js';

export default function AdminDonations() {
  const [donations, setDonations] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [search, setSearch] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('all');
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const qs = new URLSearchParams();
      if (campaignFilter !== 'all') qs.set('campaign_id', campaignFilter);
      if (search.trim()) qs.set('search', search.trim());
      const [don, cmp] = await Promise.all([
        apiFetch(`/donations?${qs.toString()}`),
        apiFetch('/public/campaigns'),
      ]);
      setDonations(don.donations);
      setCampaigns(cmp.campaigns);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, [campaignFilter]);

  const openReceipt = async (id) => {
    try {
      const res = await apiFetch(`/donations/${id}/receipt`);
      setReceipt(res);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExport = async () => {
    try {
      await downloadFile('/donations/export/csv', 'vts-ngo-donation-ledger.csv');
    } catch (err) {
      setError(err.message);
    }
  };

  const total = donations.reduce((s, d) => s + Number(d.amount), 0);

  return (
    <Layout
      title="Immutable Donation Ledger"
      subtitle="Append-only record of all confirmed donations. Updates and deletions are blocked by SQL triggers."
      actions={
        <button onClick={handleExport} className="btn-primary">
          <Download className="h-4 w-4" /> Export Ledger CSV
        </button>
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
        <span className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-emerald-700" />
          <strong>Constraint 2.4 Enforced:</strong> Confirmed donation ledger entries are immutable (read-only) for audit integrity.
        </span>
        <span className="font-bold">Filtered Total: {formatINR(total)}</span>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="card mb-4 flex flex-wrap items-center gap-3 p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            className="input-field pl-9"
            placeholder="Search by donor, email, receipt no, or transaction ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
          />
        </div>
        <select
          className="input-field w-full sm:w-64"
          value={campaignFilter}
          onChange={(e) => setCampaignFilter(e.target.value)}
        >
          <option value="all">All Funds &amp; Campaigns</option>
          <option value="general">General NGO Fund</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
        <button onClick={load} className="btn-secondary">Filter</button>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px]">
          <thead className="border-b border-line bg-canvas">
            <tr>
              <th className="table-th">Receipt / Txn ID</th>
              <th className="table-th">Date</th>
              <th className="table-th">Donor</th>
              <th className="table-th">Fund Allocation</th>
              <th className="table-th">Mode / Type</th>
              <th className="table-th text-right">Amount</th>
              <th className="table-th">Status</th>
              <th className="table-th text-right">Receipt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {donations.map((d) => (
              <tr key={d.id} className="hover:bg-canvas/60">
                <td className="table-td">
                  <p className="font-mono text-xs font-bold text-brand-800">{d.receipt_number}</p>
                  <p className="font-mono text-[11px] text-muted">{d.transaction_id}</p>
                </td>
                <td className="table-td text-xs text-muted">{formatDateTime(d.created_at)}</td>
                <td className="table-td">
                  <p className="font-semibold text-ink">
                    {d.donor_name} {d.is_anonymous ? <span className="text-[10px] font-normal text-muted">(Anon public)</span> : null}
                  </p>
                  <p className="text-xs text-muted">{d.donor_email}</p>
                </td>
                <td className="table-td text-sm font-medium text-ink">
                  {d.campaign_title || 'General NGO Fund'}
                </td>
                <td className="table-td text-xs">
                  <span className="font-semibold text-ink">{d.payment_method}</span>
                  <span className="block capitalize text-muted">{d.donation_type}</span>
                </td>
                <td className="table-td text-right font-bold text-brand-900">{formatINR(d.amount)}</td>
                <td className="table-td"><Badge status={d.status} /></td>
                <td className="table-td text-right">
                  <button onClick={() => openReceipt(d.id)} className="btn-secondary !py-1.5 !px-3 text-xs">
                    <Download className="h-3.5 w-3.5" /> View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </Layout>
  );
}
