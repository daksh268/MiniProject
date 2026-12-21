import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  HeartHandshake,
  Printer,
  ReceiptIndianRupee,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import StatCard from '../../components/StatCard.jsx';
import Badge from '../../components/Badge.jsx';
import ProgressBar from '../../components/ProgressBar.jsx';
import { apiFetch, downloadFile } from '../../lib/api.js';
import { formatINR, percent } from '../../lib/format.js';

const PIE_COLORS = ['#134E4A', '#C9732B', '#2E7D73', '#D98236', '#49988E', '#8C4716', '#6F829E'];

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/admin/analytics')
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  const handleExportAudit = async () => {
    try {
      await downloadFile('/expenses/export/audit-csv', 'vts-ngo-audit-financial-report.csv');
    } catch (err) {
      setError(err.message);
    }
  };

  const kpis = data?.kpis;

  return (
    <Layout
      title="Admin Analytics & Audit Overview"
      subtitle="Real-time donations, active volunteers, fund utilization, remaining balance, and campaign traceability."
      actions={
        <>
          <button onClick={() => window.print()} className="btn-secondary no-print">
            <Printer className="h-4 w-4" /> Print Report
          </button>
          <button onClick={handleExportAudit} className="btn-primary no-print">
            <Download className="h-4 w-4" /> Export Audit CSV
          </button>
        </>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Primary SRS FR-6.2 KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Donations"
          value={kpis ? formatINR(kpis.total_donations) : '—'}
          hint={kpis ? `${kpis.donation_count} confirmed immutable entries` : ''}
          icon={ReceiptIndianRupee}
          tone="brand"
        />
        <StatCard
          label="Active Volunteers"
          value={kpis ? kpis.active_volunteers : '—'}
          hint={kpis ? `${kpis.pending_volunteers} pending • ${kpis.verified_hours} verified hrs` : ''}
          icon={Users}
          tone="emerald"
        />
        <StatCard
          label="Funds Utilized"
          value={kpis ? formatINR(kpis.funds_utilized) : '—'}
          hint={kpis ? `${kpis.aid_distribution_count} linked aid deliveries` : ''}
          icon={Wallet}
          tone="warm"
        />
        <StatCard
          label="Remaining Balance"
          value={kpis ? formatINR(kpis.remaining_balance) : '—'}
          hint={kpis ? `${kpis.active_campaigns} active campaigns` : ''}
          icon={TrendingUp}
          tone="sky"
        />
      </div>

      {/* Charts */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="card p-6 lg:col-span-7">
          <h2 className="font-display text-lg font-semibold text-ink">
            Monthly Inflow vs Utilization
          </h2>
          <p className="text-xs text-muted">Confirmed donations compared against audited expenses (INR)</p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.cashflow || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E3DB" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#5A6764' }} />
                <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 12, fill: '#5A6764' }} />
                <Tooltip
                  formatter={(v) => formatINR(v)}
                  contentStyle={{ borderRadius: 12, borderColor: '#E5E3DB', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="donations" name="Donations (In)" fill="#134E4A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses (Out)" fill="#C9732B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6 lg:col-span-5">
          <h2 className="font-display text-lg font-semibold text-ink">
            Expense Allocation by Category
          </h2>
          <p className="text-xs text-muted">Breakdown of operational and campaign disbursements</p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.expenseByCategory || []}
                  dataKey="total"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={90}
                  paddingAngle={3}
                >
                  {(data?.expenseByCategory || []).map((_entry, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* End-to-End Campaign Traceability Table */}
      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              End-to-End Campaign Fund Traceability
            </h2>
            <p className="text-xs text-muted">
              Donations raised, audited expenses, and linked beneficiary aid value per campaign.
            </p>
          </div>
          <Link to="/admin/campaigns" className="btn-secondary !py-1.5 !px-3 text-xs no-print">
            Manage Campaigns
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Campaign</th>
                <th className="table-th">Status</th>
                <th className="table-th">Progress</th>
                <th className="table-th text-right">Raised</th>
                <th className="table-th text-right">Expenses</th>
                <th className="table-th text-right">Aid Value</th>
                <th className="table-th text-right">Net Available</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(data?.campaignSummary || []).map((c) => {
                const net = Number(c.raised_amount) - Number(c.expenses_total);
                return (
                  <tr key={c.id} className="hover:bg-canvas/60">
                    <td className="table-td">
                      <p className="font-semibold text-ink">{c.title}</p>
                      <p className="text-xs text-muted">
                        {c.category} • {c.donor_count} {Number(c.donor_count) === 1 ? 'donor' : 'donors'}
                      </p>
                    </td>
                    <td className="table-td"><Badge status={c.status} /></td>
                    <td className="table-td w-40">
                      <ProgressBar value={c.raised_amount} max={c.target_amount} height="h-2" />
                      <p className="mt-1 text-[11px] text-muted">
                        {percent(c.raised_amount, c.target_amount)}% of {formatINR(c.target_amount, true)}
                      </p>
                    </td>
                    <td className="table-td text-right font-semibold text-brand-900">{formatINR(c.raised_amount)}</td>
                    <td className="table-td text-right text-warm-700">{formatINR(c.expenses_total)}</td>
                    <td className="table-td text-right text-emerald-700">{formatINR(c.aid_value)}</td>
                    <td className="table-td text-right font-bold text-ink">{formatINR(net)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-6 grid gap-4 sm:grid-cols-3 no-print">
        <Link to="/admin/beneficiaries" className="card flex items-center gap-3 p-4 hover:border-brand-300">
          <HeartHandshake className="h-6 w-6 text-brand-700" />
          <div>
            <p className="text-sm font-semibold text-ink">Beneficiaries &amp; Aid</p>
            <p className="text-xs text-muted">{kpis?.beneficiary_count || 0} confidential records</p>
          </div>
        </Link>
        <Link to="/admin/volunteers" className="card flex items-center gap-3 p-4 hover:border-brand-300">
          <Users className="h-6 w-6 text-emerald-700" />
          <div>
            <p className="text-sm font-semibold text-ink">Volunteer Approvals</p>
            <p className="text-xs text-muted">{kpis?.pending_volunteers || 0} awaiting review</p>
          </div>
        </Link>
        <Link to="/admin/system" className="card flex items-center gap-3 p-4 hover:border-brand-300">
          <Download className="h-6 w-6 text-warm-600" />
          <div>
            <p className="text-sm font-semibold text-ink">Audit Logs &amp; Backups</p>
            <p className="text-xs text-muted">Automated snapshot registry</p>
          </div>
        </Link>
      </div>
    </Layout>
  );
}
