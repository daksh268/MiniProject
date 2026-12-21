import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Plus, Printer, Trash2 } from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import Modal from '../../components/Modal.jsx';
import { apiFetch, downloadFile } from '../../lib/api.js';
import { formatDate, formatINR, todayISO } from '../../lib/format.js';

const EXPENSE_CATEGORIES = [
  'Program Supplies',
  'Logistics',
  'Medical Equipment',
  'Education Materials',
  'Venue & Events',
  'Staff Operations',
  'Administration',
  'Emergency Relief',
];

const EMPTY_FORM = {
  campaign_id: '',
  category: 'Program Supplies',
  vendor: '',
  purpose: '',
  amount: '',
  expense_date: todayISO(),
  reference_no: '',
};

export default function AdminExpenses() {
  const [expenses, setExpenses] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [ex, cmp] = await Promise.all([
        apiFetch('/expenses'),
        apiFetch('/public/campaigns'),
      ]);
      setExpenses(ex.expenses);
      setCampaigns(cmp.campaigns);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const flash = (msg) => {
    setMessage(msg);
    setTimeout(() => setMessage(''), 4000);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/expenses', {
        method: 'POST',
        body: {
          ...form,
          campaign_id: form.campaign_id ? Number(form.campaign_id) : null,
          amount: Number(form.amount),
        },
      });
      setModalOpen(false);
      setForm(EMPTY_FORM);
      load();
      flash('Expense logged and added to audit report.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (ex) => {
    if (!window.confirm(`Delete expense entry (${ex.vendor} — ${formatINR(ex.amount)})?`)) return;
    try {
      await apiFetch(`/expenses/${ex.id}`, { method: 'DELETE' });
      load();
      flash('Expense deleted.');
    } catch (err) {
      setError(err.message);
    }
  };

  const totalOut = expenses.reduce((s, e) => s + Number(e.amount), 0);

  return (
    <Layout
      title="Expense Logging & Audit Reports"
      subtitle="Log operational and campaign-specific disbursements with vendor & invoice notes (FR-6)."
      actions={
        <>
          <button onClick={() => window.print()} className="btn-secondary no-print">
            <Printer className="h-4 w-4" /> Print
          </button>
          <button onClick={() => downloadFile('/expenses/export/audit-csv', 'vts-ngo-audit-financial-report.csv')} className="btn-secondary no-print">
            <Download className="h-4 w-4" /> Audit CSV
          </button>
          <button onClick={() => setModalOpen(true)} className="btn-primary no-print">
            <Plus className="h-4 w-4" /> Log Expense
          </button>
        </>
      }
    >
      {message && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {message}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="card mb-5 flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Total Logged Expenses</p>
          <p className="font-display text-3xl font-bold text-warm-700">{formatINR(totalOut)}</p>
        </div>
        <p className="text-xs text-muted">{expenses.length} itemized disbursements with vendor traceability</p>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px]">
          <thead className="border-b border-line bg-canvas">
            <tr>
              <th className="table-th">Date / Ref</th>
              <th className="table-th">Vendor &amp; Purpose</th>
              <th className="table-th">Category</th>
              <th className="table-th">Fund Allocation</th>
              <th className="table-th text-right">Amount</th>
              <th className="table-th text-right no-print">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {expenses.map((ex) => (
              <tr key={ex.id} className="hover:bg-canvas/60">
                <td className="table-td">
                  <p className="text-xs font-semibold text-ink">{formatDate(ex.expense_date)}</p>
                  <p className="font-mono text-[11px] text-muted">{ex.reference_no || '—'}</p>
                </td>
                <td className="table-td">
                  <p className="font-semibold text-ink">{ex.vendor}</p>
                  <p className="text-xs text-muted">{ex.purpose}</p>
                </td>
                <td className="table-td text-xs font-medium text-brand-800">{ex.category}</td>
                <td className="table-td text-xs">{ex.campaign_title || 'Operational / General Fund'}</td>
                <td className="table-td text-right font-bold text-warm-700">{formatINR(ex.amount)}</td>
                <td className="table-td text-right no-print">
                  <button onClick={() => handleDelete(ex)} className="btn-ghost !py-1.5 !px-2 text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log NGO Expense">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Expense Date</label>
              <input type="date" required className="input-field" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Amount (INR ₹)</label>
              <input type="number" min="1" step="0.01" required className="input-field" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Category</label>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Invoice / Reference No</label>
              <input className="input-field" value={form.reference_no} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} placeholder="INV-2026-001" />
            </div>
          </div>
          <div>
            <label className="label-text">Fund / Campaign</label>
            <select className="input-field" value={form.campaign_id} onChange={(e) => setForm({ ...form, campaign_id: e.target.value })}>
              <option value="">Operational / General Fund</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Vendor / Payee</label>
            <input required className="input-field" value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Purpose Notes</label>
            <textarea rows={2} required className="input-field" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">Save Expense Entry</button>
        </form>
      </Modal>
    </Layout>
  );
}
