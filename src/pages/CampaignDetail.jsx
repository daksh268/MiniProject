import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  HandHeart,
  HeartHandshake,
  MapPin,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import PublicNavbar from '../components/PublicNavbar.jsx';
import CampaignArt from '../components/CampaignArt.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import Badge from '../components/Badge.jsx';
import DonateModal from '../components/DonateModal.jsx';
import ReceiptModal from '../components/ReceiptModal.jsx';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { formatDate, formatINR, percent } from '../lib/format.js';

export default function CampaignDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [allCampaigns, setAllCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showDonate, setShowDonate] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [detail, list] = await Promise.all([
        apiFetch(`/public/campaigns/${id}`),
        apiFetch('/public/campaigns'),
      ]);
      setData(detail);
      setAllCampaigns(list.campaigns);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleDonate = () => {
    if (!user) {
      navigate('/login', { state: { hint: 'Please sign in as a Donor to contribute to this campaign.' } });
      return;
    }
    if (user.role === 'donor' || user.role === 'admin') {
      setShowDonate(true);
    } else {
      navigate('/login', { state: { hint: 'Switch to a Donor or Admin account to donate.' } });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas">
        <PublicNavbar />
        <div className="mx-auto max-w-5xl px-4 py-12">
          <div className="card h-96 animate-pulse bg-stone-100" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-canvas">
        <PublicNavbar />
        <div className="mx-auto max-w-3xl px-4 py-16 text-center">
          <p className="font-display text-2xl font-semibold text-ink">Campaign unavailable</p>
          <p className="mt-2 text-sm text-muted">{error || 'Could not load campaign details.'}</p>
          <Link to="/" className="btn-primary mt-6">Back to Campaigns</Link>
        </div>
      </div>
    );
  }

  const { campaign, updates, recentSupporters, expenseBreakdown, events } = data;
  const pct = percent(campaign.raised_amount, campaign.target_amount);

  return (
    <div className="min-h-screen bg-canvas">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> All Campaigns
        </Link>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="card overflow-hidden">
              <CampaignArt
                imageKey={campaign.image_key}
                imageUrl={campaign.image_url}
                imageUrls={campaign.image_urls}
                category={campaign.category}
                alt={campaign.title}
                className="h-72 sm:h-[420px]"
              />
              <div className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge status={campaign.status} />
                  {campaign.location && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                      <MapPin className="h-3.5 w-3.5 text-warm-500" /> {campaign.location}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                    <CalendarDays className="h-3.5 w-3.5 text-brand-700" /> Deadline: {formatDate(campaign.deadline)}
                  </span>
                </div>
                <h1 className="mt-3 font-display text-3xl font-semibold text-ink">
                  {campaign.title}
                </h1>
                <p className="mt-4 leading-relaxed text-ink/85">{campaign.description}</p>
              </div>
            </div>

            {/* Fund Utilization Updates */}
            <div className="card p-6">
              <h2 className="font-display text-xl font-semibold text-ink">
                Fund Utilization &amp; Field Updates
              </h2>
              {updates.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Field updates will appear here as funds are deployed.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {updates.map((u) => (
                    <div key={u.id} className="rounded-xl border border-line bg-canvas p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold text-ink">{u.title}</h3>
                        <span className="text-xs text-muted">{formatDate(u.created_at)}</span>
                      </div>
                      <p className="mt-1.5 text-sm text-muted">{u.summary}</p>
                      {Number(u.amount_deployed) > 0 && (
                        <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Amount Deployed: {formatINR(u.amount_deployed)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Expense Breakdown */}
            <div className="card p-6">
              <h2 className="font-display text-xl font-semibold text-ink">
                Audited Expense Allocation
              </h2>
              {expenseBreakdown.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No disbursements logged yet for this campaign.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {expenseBreakdown.map((item) => (
                    <div key={item.category}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-medium text-ink">{item.category}</span>
                        <span className="font-semibold text-brand-800">{formatINR(item.total)}</span>
                      </div>
                      <ProgressBar
                        value={item.total}
                        max={Math.max(campaign.utilized_amount, 1)}
                        color="warm"
                        height="h-2"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {events.length > 0 && (
              <div className="card p-6">
                <h2 className="font-display text-xl font-semibold text-ink">Related Volunteer Drives</h2>
                <div className="mt-4 divide-y divide-line">
                  {events.map((ev) => (
                    <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                      <div>
                        <p className="font-semibold text-ink">{ev.title}</p>
                        <p className="text-xs text-muted">
                          {formatDate(ev.event_date)} • {ev.event_time} • {ev.location}
                        </p>
                      </div>
                      <Badge status={ev.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Sidebar Donation Card */}
          <div className="space-y-6 lg:col-span-4">
            <div className="card sticky top-24 p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">Campaign Progress</p>
              <p className="mt-1 font-display text-3xl font-bold text-brand-900">
                {formatINR(campaign.raised_amount)}
              </p>
              <p className="text-xs text-muted">raised of {formatINR(campaign.target_amount)} goal</p>

              <div className="mt-4">
                <ProgressBar value={campaign.raised_amount} max={campaign.target_amount} color={pct >= 100 ? 'emerald' : 'brand'} height="h-3" />
                <div className="mt-2 flex justify-between text-xs font-semibold">
                  <span className="text-brand-800">{pct}% funded</span>
                  <span className="text-muted">{campaign.donor_count} contributions</span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-canvas p-3">
                  <Wallet className="mx-auto h-4 w-4 text-warm-600" />
                  <p className="mt-1 text-sm font-bold text-ink">{formatINR(campaign.utilized_amount, true)}</p>
                  <p className="text-[11px] text-muted">Funds Utilized</p>
                </div>
                <div className="rounded-xl bg-canvas p-3">
                  <HeartHandshake className="mx-auto h-4 w-4 text-brand-700" />
                  <p className="mt-1 text-sm font-bold text-ink">{campaign.beneficiary_count}</p>
                  <p className="text-[11px] text-muted">Beneficiaries</p>
                </div>
              </div>

              {Number(campaign.unit_cost) > 0 && (
                <div className="mt-4 rounded-xl border border-warm-200 bg-warm-50 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-warm-700">
                    <Utensils className="h-3.5 w-3.5" /> Expense per One-Time Meal / Work
                  </p>
                  <p className="mt-1 font-display text-xl font-semibold text-ink">
                    {formatINR(campaign.unit_cost)}{' '}
                    <span className="font-sans text-xs font-medium text-muted">
                      / {campaign.unit_label || 'unit'}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-warm-700">
                    ≈ {Math.floor(Number(campaign.raised_amount) / Number(campaign.unit_cost)).toLocaleString('en-IN')}{' '}
                    {campaign.unit_label || 'unit'}(s) funded so far
                  </p>
                </div>
              )}

              {campaign.status === 'active' ? (
                <button onClick={handleDonate} className="btn-warm mt-6 w-full py-3">
                  <HandHeart className="h-4 w-4" />
                  Donate to This Campaign
                </button>
              ) : (
                <div className="mt-6 rounded-xl border border-line bg-canvas p-3 text-center text-xs font-semibold text-muted">
                  This campaign is currently {campaign.status} and not accepting new donations.
                </div>
              )}

              <div className="mt-6 border-t border-line pt-5">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                  <Users className="h-3.5 w-3.5" /> Recent Supporters
                </h3>
                <div className="mt-3 space-y-2.5">
                  {recentSupporters.map((s, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-ink">{s.supporter_name}</span>
                      <span className="shrink-0 font-semibold text-brand-800">{formatINR(s.amount)}</span>
                    </div>
                  ))}
                  {recentSupporters.length === 0 && (
                    <p className="text-xs text-muted">Be the first to support this drive!</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <DonateModal
        open={showDonate}
        onClose={() => setShowDonate(false)}
        campaigns={allCampaigns}
        initialCampaignId={campaign.id}
        onSuccess={(res) => {
          setReceipt(res.receipt);
          load();
        }}
      />
      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
