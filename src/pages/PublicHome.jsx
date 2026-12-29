import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  HandHeart,
  HeartHandshake,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';
import PublicNavbar from '../components/PublicNavbar.jsx';
import CampaignArt from '../components/CampaignArt.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import Badge from '../components/Badge.jsx';
import DonateModal from '../components/DonateModal.jsx';
import ReceiptModal from '../components/ReceiptModal.jsx';
import BrandLogo from '../components/BrandLogo.jsx';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { daysLeft, formatDate, formatINR, percent } from '../lib/format.js';

const CATEGORIES = ['All', 'Education', 'Healthcare', 'Clean Water', 'Food & Nutrition', 'Relief', 'Environment'];

const HERO_SLIDES = [
  { src: '/hero/hero-1.jpg', alt: 'Community tree plantation drive' },
  { src: '/hero/hero-2.jpg', alt: 'Volunteers serving hot nutritious meals to children' },
  { src: '/hero/hero-3.jpg', alt: 'Outdoor education and learning session with children' },
  { src: '/hero/hero-4.jpg', alt: 'Free rural healthcare and pediatric checkup camp' },
  { src: '/hero/hero-5.jpg', alt: 'Smiling children supported by VTS NGO programs' },
];

export default function PublicHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [donateCampaignId, setDonateCampaignId] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [heroSlide, setHeroSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroSlide((i) => (i + 1) % HERO_SLIDES.length);
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const loadData = async () => {
    try {
      const [ov, cmp] = await Promise.all([
        apiFetch('/public/overview'),
        apiFetch('/public/campaigns'),
      ]);
      setOverview(ov);
      setCampaigns(cmp.campaigns);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredCampaigns = campaigns.filter((c) => {
    const matchCat = category === 'All' || c.category === category;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.location.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const handleDonateClick = (campaignId) => {
    if (!user) {
      navigate('/login', { state: { hint: 'Please sign in as a Donor (or register free) to contribute and receive your instant 80G receipt.' } });
      return;
    }
    if (user.role === 'donor' || user.role === 'admin') {
      setDonateCampaignId(campaignId ?? '');
    } else {
      navigate('/login', { state: { hint: 'Donations require a Donor or Admin account.' } });
    }
  };

  const stats = overview?.stats;

  return (
    <div className="min-h-screen bg-canvas">
      <PublicNavbar />

      {/* Editorial Hero Section with Auto-Advancing 2s Background Slideshow */}
      <section className="relative overflow-hidden border-b border-line bg-brand-900 text-white">
        {/* Background Image Slides */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {HERO_SLIDES.map((slide, idx) => (
            <img
              key={slide.src}
              src={slide.src}
              alt={slide.alt}
              className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ease-in-out ${
                idx === heroSlide ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ))}
          {/* Dark teal overlay so text and stat cards stay crisp and legible */}
          <div className="absolute inset-0 bg-gradient-to-br from-brand-900/90 via-brand-900/75 to-brand-800/65" />
          <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-warm-400/15 blur-3xl" />
          <div className="absolute -bottom-24 left-10 h-80 w-80 rounded-full bg-brand-400/20 blur-3xl" />
        </div>

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-warm-100 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-warm-200" />
              80G Certified • End-to-End Fund Traceability
            </div>
            <h1 className="mt-6 font-display text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-[56px]">
              Every rupee tracked.{' '}
              <span className="text-warm-200">Every life uplifted</span> with dignity.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-brand-100 sm:text-lg">
              VTS NGO unites donors, volunteers, field coordinators, and administrators on one transparent platform—from real-time fundraising progress to verified beneficiary aid delivery.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button onClick={() => handleDonateClick('')} className="btn-warm px-6 py-3 text-sm">
                <HandHeart className="h-4 w-4" />
                Support a Cause
              </button>
              <Link to="/register?role=volunteer" className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-sm transition-all hover:bg-white/20">
                <Users className="h-4 w-4" />
                Become a Volunteer
              </Link>
              <Link to="/login" className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-semibold text-brand-100 hover:text-white">
                Role Login <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="grid grid-cols-2 gap-4 rounded-3xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-brand-200">
                  Total Raised
                </p>
                <p className="mt-1.5 font-display text-2xl font-semibold sm:text-3xl">
                  {stats ? formatINR(stats.total_donations, true) : '—'}
                </p>
                <p className="mt-1 text-xs text-brand-200">
                  {stats ? `${stats.donation_count} confirmed gifts` : 'Loading...'}
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-brand-200">
                  Funds Utilized
                </p>
                <p className="mt-1.5 font-display text-2xl font-semibold text-warm-200 sm:text-3xl">
                  {stats ? formatINR(stats.total_utilized, true) : '—'}
                </p>
                <p className="mt-1 text-xs text-brand-200">Audited disbursements</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-brand-200">
                  Active Volunteers
                </p>
                <p className="mt-1.5 font-display text-2xl font-semibold sm:text-3xl">
                  {stats ? stats.active_volunteers : '—'}
                </p>
                <p className="mt-1 text-xs text-brand-200">
                  {stats ? `${stats.volunteer_hours} hrs verified` : ''}
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-brand-200">
                  Lives Reached
                </p>
                <p className="mt-1.5 font-display text-2xl font-semibold sm:text-3xl">
                  {stats ? stats.beneficiaries_served : '—'}
                </p>
                <p className="mt-1 text-xs text-brand-200">Verified households</p>
              </div>
            </div>
          </div>
        </div>

        {/* Hero Slideshow Indicator Dots */}
        <div className="relative z-10 flex justify-center gap-2 pb-5">
          {HERO_SLIDES.map((slide, idx) => (
            <button
              key={slide.src}
              type="button"
              onClick={() => setHeroSlide(idx)}
              aria-label={`Show hero slide ${idx + 1}: ${slide.alt}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === heroSlide
                  ? 'w-7 bg-warm-200'
                  : 'w-2 bg-white/45 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      </section>

      {/* Active Campaigns Section (FR-2.2) */}
      <section id="campaigns" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-warm-600">
              Live Fundraising Drives
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-semibold text-ink">
              Active Social Campaigns
            </h2>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              className="input-field pl-10"
              placeholder="Search campaigns or locations..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-6 flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
                category === cat
                  ? 'border-brand-700 bg-brand-700 text-white shadow-sm'
                  : 'border-line bg-white text-muted hover:border-brand-300 hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card h-96 animate-pulse bg-stone-100" />
            ))}
          </div>
        ) : filteredCampaigns.length === 0 ? (
          <div className="card mt-8 p-12 text-center">
            <p className="font-display text-lg font-medium text-ink">No matching campaigns found.</p>
            <p className="mt-1 text-sm text-muted">Try clearing your search or switching category tags.</p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCampaigns.map((c) => {
              const pct = percent(c.raised_amount, c.target_amount);
              const left = daysLeft(c.deadline);
              return (
                <article key={c.id} className="card flex flex-col overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-elevated">
                  <div className="relative">
                    <CampaignArt
                      imageKey={c.image_key}
                      imageUrl={c.image_url}
                      imageUrls={c.image_urls}
                      category={c.category}
                      alt={c.title}
                      className="h-56"
                    />
                    <div className="absolute right-3 top-3">
                      <Badge status={c.status} className="shadow-sm" />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <Link
                      to={`/campaigns/${c.id}`}
                      className="font-display text-lg font-semibold leading-snug text-ink transition-colors hover:text-brand-700"
                    >
                      {c.title}
                    </Link>
                    <p className="mt-2 line-clamp-2 text-sm text-muted">{c.description}</p>

                    {c.location && (
                      <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-muted">
                        <MapPin className="h-3.5 w-3.5 text-warm-500" />
                        {c.location}
                      </p>
                    )}

                    {Number(c.unit_cost) > 0 && (
                      <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-lg border border-warm-200 bg-warm-50 px-2.5 py-1 text-xs font-semibold text-warm-700">
                        <Utensils className="h-3.5 w-3.5" />
                        {formatINR(c.unit_cost)} / {c.unit_label || 'one-time meal or work'}
                      </p>
                    )}

                    <div className="mt-auto pt-5">
                      <div className="mb-1.5 flex items-baseline justify-between text-sm">
                        <span className="font-bold text-brand-900">{formatINR(c.raised_amount)}</span>
                        <span className="text-xs font-semibold text-warm-700">{pct}% funded</span>
                      </div>
                      <ProgressBar value={c.raised_amount} max={c.target_amount} color={pct >= 100 ? 'emerald' : 'brand'} />
                      <div className="mt-2 flex items-center justify-between text-xs text-muted">
                        <span>Goal: {formatINR(c.target_amount)}</span>
                        <span>
                          {c.status === 'closed'
                            ? 'Completed'
                            : left !== null && left > 0
                            ? `${left} days left`
                            : 'Ongoing'}
                        </span>
                      </div>

                      <div className="mt-4 flex gap-2">
                        <Link to={`/campaigns/${c.id}`} className="btn-secondary flex-1 !py-2 text-xs">
                          Details &amp; Impact
                        </Link>
                        {c.status === 'active' && (
                          <button
                            onClick={() => handleDonateClick(c.id)}
                            className="btn-warm flex-1 !py-2 text-xs"
                          >
                            Donate
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Field Impact Updates */}
      <section id="impact" className="border-y border-line bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">
                Proof of Work
              </p>
              <h2 className="mt-1.5 font-display text-3xl font-semibold text-ink">
                Recent Fund Utilization Updates
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" /> Linked to Audited Expenses
            </span>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {(overview?.recentUpdates || []).map((u) => (
              <div key={u.id} className="rounded-2xl border border-line bg-canvas p-5 transition-shadow hover:shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge status="active">{u.category}</Badge>
                  <span className="text-xs text-muted">{formatDate(u.created_at)}</span>
                </div>
                <h3 className="mt-3 font-display text-lg font-semibold text-ink">{u.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{u.summary}</p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
                  <Link to={`/campaigns/${u.campaign_id}`} className="font-semibold text-brand-700 hover:underline">
                    {u.campaign_title}
                  </Link>
                  {Number(u.amount_deployed) > 0 && (
                    <span className="font-semibold text-warm-700">
                      Deployed: {formatINR(u.amount_deployed)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Upcoming Volunteer Drives */}
      <section id="events" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-warm-600">
              Join On The Ground
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-semibold text-ink">
              Upcoming Volunteer Drives
            </h2>
          </div>
          <Link to="/register?role=volunteer" className="btn-secondary">
            Register as Volunteer <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {(overview?.upcomingEvents || []).map((ev) => (
            <div key={ev.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Badge status="upcoming">{ev.event_date}</Badge>
                  <h3 className="mt-2 font-display text-lg font-semibold text-ink">{ev.title}</h3>
                </div>
                <span className="rounded-xl bg-brand-50 px-3 py-1.5 text-center text-xs font-bold text-brand-800">
                  {ev.registered_count}/{ev.capacity}
                  <span className="block text-[10px] font-medium text-brand-600">Joined</span>
                </span>
              </div>
              <p className="mt-2 text-sm text-muted">{ev.description}</p>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted">
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5 text-brand-700" /> {formatDate(ev.event_date)}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-brand-700" /> {ev.event_time}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-warm-500" /> {ev.location}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Role-Based Architecture & Transparency Banner */}
      <section id="transparency" className="border-t border-line bg-brand-50/60 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">
              Role-Based Multi-Portal Architecture
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-semibold text-ink">
              Purpose-built portals for every stakeholder
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: HandHeart,
                title: 'Donor Portal',
                desc: 'Discover campaigns, make one-time or recurring gifts, download 80G receipts & track utilization.',
              },
              {
                icon: Users,
                title: 'Volunteer Portal',
                desc: 'Apply with skills, join field drives, view assigned tasks, log hours & download certificates.',
              },
              {
                icon: HeartHandshake,
                title: 'Coordinator / Staff',
                desc: 'Update field distributions, record campaign-linked aid delivery & mark event attendance.',
              },
              {
                icon: Lock,
                title: 'NGO Administrator',
                desc: 'Full CRUD, immutable donation ledger, expense analytics, CSV audit reports & automated backups.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="card p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold text-ink">{item.title}</h3>
                  <p className="mt-1.5 text-sm text-muted">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-brand-900 py-10 text-brand-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div>
            <BrandLogo light size="sm" />
            <p className="mt-2 text-xs text-brand-200">
              {overview?.org?.name || 'VTS NGO'} • Reg: {overview?.org?.regNo || 'NGO/MH/2021/0048219'} • 80G: {overview?.org?.taxExemptionNo || 'AABTS9482K20214'}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1">
              <Sparkles className="h-3.5 w-3.5 text-warm-200" />
              Immutable Financial Ledger
            </span>
            <Link to="/login" className="font-semibold text-white hover:underline">
              Portal Login
            </Link>
          </div>
        </div>
      </footer>

      <DonateModal
        open={donateCampaignId !== null}
        onClose={() => setDonateCampaignId(null)}
        campaigns={campaigns}
        initialCampaignId={donateCampaignId}
        onSuccess={(res) => {
          setReceipt(res.receipt);
          loadData();
        }}
      />
      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
