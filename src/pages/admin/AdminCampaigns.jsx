import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  MessageSquarePlus,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import Badge from '../../components/Badge.jsx';
import ProgressBar from '../../components/ProgressBar.jsx';
import Modal from '../../components/Modal.jsx';
import { apiFetch } from '../../lib/api.js';
import { formatDate, formatINR, percent } from '../../lib/format.js';

const CATEGORIES = ['Education', 'Healthcare', 'Relief', 'Food & Nutrition', 'Clean Water', 'Environment', 'Community'];
const EMPTY_FORM = {
  title: '',
  category: 'Education',
  description: '',
  target_amount: '250000',
  deadline: '2027-06-30',
  status: 'active',
  location: '',
};

export default function AdminCampaigns() {
  const [campaigns, setCampaigns] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [updateTarget, setUpdateTarget] = useState(null);
  const [updateForm, setUpdateForm] = useState({ title: '', summary: '', amount_deployed: '0' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await apiFetch('/public/campaigns');
      setCampaigns(res.campaigns);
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

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      title: c.title,
      category: c.category,
      description: c.description,
      target_amount: String(c.target_amount),
      deadline: c.deadline,
      status: c.status,
      location: c.location || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiFetch(`/campaigns/${editing.id}`, { method: 'PUT', body: form });
        flash('Campaign updated successfully.');
      } else {
        await apiFetch('/campaigns', { method: 'POST', body: form });
        flash('New campaign created and published.');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const setStatus = async (c, status) => {
    setError('');
    try {
      await apiFetch(`/campaigns/${c.id}/status`, { method: 'PATCH', body: { status } });
      flash(`Campaign marked ${status}.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Delete "${c.title}"? Campaigns with donations cannot be deleted.`)) return;
    setError('');
    try {
      await apiFetch(`/campaigns/${c.id}`, { method: 'DELETE' });
      flash('Campaign deleted.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handlePostUpdate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch(`/campaigns/${updateTarget.id}/updates`, {
        method: 'POST',
        body: updateForm,
      });
      setUpdateTarget(null);
      setUpdateForm({ title: '', summary: '', amount_deployed: '0' });
      flash('Public fund utilization update posted.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout
      title="Campaign & Fundraising Management"
      subtitle="Create, update, pause, or close campaigns and publish donor transparency updates (FR-2.1)."
      actions={
        <button onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" /> Create Campaign
        </button>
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

      <div className="grid gap-5 md:grid-cols-2">
        {campaigns.map((c) => {
          const pct = percent(c.raised_amount, c.target_amount);
          return (
            <div key={c.id} className="card flex flex-col p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge status={c.status} />
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-800">
                    {c.category}
                  </span>
                </div>
                <span className="text-xs text-muted">Due {formatDate(c.deadline)}</span>
              </div>

              <h3 className="mt-3 font-display text-lg font-semibold text-ink">{c.title}</h3>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{c.description}</p>
              <p className="mt-1.5 text-xs text-muted">Location: {c.location || '—'}</p>

              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs font-semibold">
                  <span className="text-brand-900">{formatINR(c.raised_amount)} raised</span>
                  <span className="text-warm-700">{pct}% of {formatINR(c.target_amount)}</span>
                </div>
                <ProgressBar value={c.raised_amount} max={c.target_amount} height="h-2" />
                <div className="mt-1.5 flex justify-between text-[11px] text-muted">
                  <span>{c.donor_count} donations</span>
                  <span>Utilized: {formatINR(c.utilized_amount)} • {c.aid_count} aid logs</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                <button onClick={() => openEdit(c)} className="btn-secondary !py-1.5 !px-3 text-xs">
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                <button onClick={() => setUpdateTarget(c)} className="btn-secondary !py-1.5 !px-3 text-xs">
                  <MessageSquarePlus className="h-3.5 w-3.5" /> Post Update
                </button>
                {c.status !== 'active' && (
                  <button onClick={() => setStatus(c, 'active')} className="btn-ghost !py-1.5 !px-2.5 text-xs text-emerald-700">
                    <PlayCircle className="h-3.5 w-3.5" /> Activate
                  </button>
                )}
                {c.status === 'active' && (
                  <button onClick={() => setStatus(c, 'paused')} className="btn-ghost !py-1.5 !px-2.5 text-xs text-amber-700">
                    <PauseCircle className="h-3.5 w-3.5" /> Pause
                  </button>
                )}
                {c.status !== 'closed' && (
                  <button onClick={() => setStatus(c, 'closed')} className="btn-ghost !py-1.5 !px-2.5 text-xs text-slate-600">
                    <XCircle className="h-3.5 w-3.5" /> Close
                  </button>
                )}
                {Number(c.donor_count) === 0 && (
                  <button onClick={() => handleDelete(c)} className="btn-ghost ml-auto !py-1.5 !px-2 text-xs text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Campaign Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Campaign' : 'Create Fundraising Campaign'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="label-text">Campaign Title</label>
            <input required className="input-field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label-text">Category</label>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((cat) => <option key={cat}>{cat}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Target Amount (₹)</label>
              <input type="number" min="100" required className="input-field" value={form.target_amount} onChange={(e) => setForm({ ...form, target_amount: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Deadline</label>
              <input type="date" required className="input-field" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Location</label>
              <input className="input-field" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g., Pune & Satara" />
            </div>
            <div>
              <label className="label-text">Status</label>
              <select className="input-field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label-text">Description</label>
            <textarea rows={4} required className="input-field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">
            {editing ? 'Save Changes' : 'Publish Campaign'}
          </button>
        </form>
      </Modal>

      {/* Post Impact Update Modal */}
      <Modal
        open={Boolean(updateTarget)}
        onClose={() => setUpdateTarget(null)}
        title="Post Fund Utilization Update"
        subtitle={updateTarget?.title}
      >
        <form onSubmit={handlePostUpdate} className="space-y-4">
          <div>
            <label className="label-text">Update Headline</label>
            <input required className="input-field" value={updateForm.title} onChange={(e) => setUpdateForm({ ...updateForm, title: e.target.value })} placeholder="e.g., Phase 2 Water Filters Installed" />
          </div>
          <div>
            <label className="label-text">Amount Deployed (INR ₹)</label>
            <input type="number" min="0" className="input-field" value={updateForm.amount_deployed} onChange={(e) => setUpdateForm({ ...updateForm, amount_deployed: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Field Impact Summary</label>
            <textarea rows={4} required className="input-field" value={updateForm.summary} onChange={(e) => setUpdateForm({ ...updateForm, summary: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">Publish Update to Public &amp; Donor Portal</button>
        </form>
      </Modal>
    </Layout>
  );
}
