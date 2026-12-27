import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  HandHeart,
  History,
  Repeat,
  TrendingUp,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import StatCard from '../../components/StatCard.jsx';
import Badge from '../../components/Badge.jsx';
import ProgressBar from '../../components/ProgressBar.jsx';
import DonateModal from '../../components/DonateModal.jsx';
import ReceiptModal from '../../components/ReceiptModal.jsx';
import { apiFetch } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { formatDate, formatDateTime, formatINR, percent } from '../../lib/format.js';

export default function DonorPortal() {
  const { user } = useAuth();
  const [data, setData] = useState({ donations: [], summary: {}, impactUpdates: [] });
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [donateCampaignId, setDonateCampaignId] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const [my, cmp] = await Promise.all([
        apiFetch('/donations/my'),
        apiFetch('/public/campaigns'),
      ]);
      setData(my);
      setCampaigns(cmp.campaigns);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openReceipt = async (donationId) => {
    try {
      const res = await apiFetch(`/donations/${donationId}/receipt`);
      setReceipt(res);
    } catch (err) {
      setError(err.message);
    }
  };

  const activeCampaigns = campaigns.filter((c) => c.status === 'active');

  return (
    <Layout
      title={`Welcome, ${user?.name?.split(' ')[0]}`}
      subtitle="Track your historical donations, download 80G tax receipts, and inspect fund utilization."
      actions={
        <button onClick={() => setDonateCampaignId('')} className="btn-warm">
          <HandHeart className="h-4 w-4" /> Make a Donation
        </button>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Donor KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Contributed"
          value={formatINR(data.summary?.total_contributed || 0)}
          hint="Verified immutable ledger"
          icon={HandHeart}
          tone="brand"
        />
        <StatCard
          label="Donations Made"
          value={data.summary?.total_donations || 0}
          hint="Receipts ready to download"
          icon={History}
          tone="warm"
        />
        <StatCard
          label="Campaigns Supported"
          value={data.summary?.campaigns_supported || 0}
          hint="Direct program impact"
          icon={TrendingUp}
          tone="emerald"
        />
        <StatCard
          label="Recurring Pledges"
          value={data.summary?.recurring_count || 0}
          hint="Monthly / quarterly gifts"
          icon={Repeat}
          tone="sky"
        />
      </div>

      {/* Donation History Table (FR-3.3) */}
      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Historical Donation Log
            </h2>
            <p className="text-xs text-muted">
              Every confirmed gift carries a unique Transaction ID and tax-deductible receipt.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Receipt / Txn ID</th>
                <th className="table-th">Date</th>
                <th className="table-th">Fund Allocation</th>
                <th className="table-th">Type</th>
                <th className="table-th">Amount</th>
                <th className="table-th">Status</th>
                <th className="table-th text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-sm text-muted">Loading donation history...</td>
                </tr>
              ) : data.donations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center">
                    <p className="text-sm font-semibold text-ink">You haven&apos;t made a donation yet.</p>
                    <button onClick={() => setDonateCampaignId('')} className="btn-warm mt-3">
                      Support Your First Campaign
                    </button>
                  </td>
                </tr>
              ) : (
                data.donations.map((d) => (
                  <tr key={d.id} className="hover:bg-canvas/60">
                    <td className="table-td">
                      <p className="font-mono text-xs font-bold text-brand-800">{d.receipt_number}</p>
                      <p className="font-mono text-[11px] text-muted">{d.transaction_id}</p>
                    </td>
                    <td className="table-td text-xs text-muted">{formatDateTime(d.created_at)}</td>
                    <td className="table-td">
                      {d.campaign_id ? (
                        <Link to={`/campaigns/${d.campaign_id}`} className="font-semibold text-ink hover:text-brand-700 hover:underline">
                          {d.campaign_title}
                        </Link>
                      ) : (
                        <span className="font-medium text-ink">General NGO Fund</span>
                      )}
                      <p className="text-xs text-muted">{d.payment_method}{d.is_anonymous ? ' • Anonymous' : ''}</p>
                    </td>
                    <td className="table-td capitalize">{d.donation_type}</td>
                    <td className="table-td font-bold text-brand-900">{formatINR(d.amount)}</td>
                    <td className="table-td">
                      <Badge status={d.status} />
                    </td>
                    <td className="table-td text-right">
                      <button onClick={() => openReceipt(d.id)} className="btn-secondary !py-1.5 !px-3 text-xs">
                        <Download className="h-3.5 w-3.5" /> Receipt
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Fund Utilization Updates for supported campaigns */}
        <section className="card p-6 lg:col-span-5">
          <h2 className="font-display text-lg font-semibold text-ink">
            Fund Utilization Updates
          </h2>
          <p className="text-xs text-muted">Field progress from campaigns you&apos;ve supported.</p>
          <div className="mt-4 space-y-3">
            {data.impactUpdates.length === 0 ? (
              <p className="rounded-xl bg-canvas p-4 text-xs text-muted">
                Support a campaign to receive verified field utilization updates here.
              </p>
            ) : (
              data.impactUpdates.map((u) => (
                <div key={u.id} className="rounded-xl border border-line bg-canvas p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge status="active">{u.category}</Badge>
                    <span className="text-[11px] text-muted">{formatDate(u.created_at)}</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-ink">{u.title}</p>
                  <p className="mt-1 text-xs text-muted">{u.summary}</p>
                  {Number(u.amount_deployed) > 0 && (
                    <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Deployed {formatINR(u.amount_deployed)}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Browse Active Campaigns */}
        <section className="card p-6 lg:col-span-7">
          <h2 className="font-display text-lg font-semibold text-ink">
            Active Campaigns Accepting Support
          </h2>
          <p className="text-xs text-muted">Real-time funding progress across current NGO programs.</p>
          <div className="mt-4 space-y-4">
            {activeCampaigns.map((c) => {
              const pct = percent(c.raised_amount, c.target_amount);
              return (
                <div key={c.id} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge status="active">{c.category}</Badge>
                        <span className="text-xs text-muted">{c.location}</span>
                      </div>
                      <Link to={`/campaigns/${c.id}`} className="mt-1.5 block font-semibold text-ink hover:text-brand-700">
                        {c.title}
                      </Link>
                      {Number(c.unit_cost) > 0 && (
                        <p className="mt-1 text-xs font-semibold text-warm-700">
                          {formatINR(c.unit_cost)} / {c.unit_label || 'one-time meal or work'}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => setDonateCampaignId(c.id)}
                      className="btn-warm !py-1.5 !px-3 text-xs shrink-0"
                    >
                      Donate
                    </button>
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={c.raised_amount} max={c.target_amount} height="h-2" />
                    <div className="mt-1.5 flex justify-between text-xs text-muted">
                      <span><strong className="text-ink">{formatINR(c.raised_amount)}</strong> raised</span>
                      <span>{pct}% of {formatINR(c.target_amount)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <DonateModal
        open={donateCampaignId !== null}
        onClose={() => setDonateCampaignId(null)}
        campaigns={campaigns}
        initialCampaignId={donateCampaignId}
        onSuccess={(res) => {
          setReceipt(res.receipt);
          load();
        }}
      />
      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </Layout>
  );
}
