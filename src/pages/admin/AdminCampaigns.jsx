import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ImagePlus,
  MessageSquarePlus,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import Badge from '../../components/Badge.jsx';
import CampaignArt from '../../components/CampaignArt.jsx';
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
  image_url: '',
  unit_cost: '',
  unit_label: '',
};

/**
 * Resize and compress uploaded image client-side so DB & serverless payloads stay lightweight.
 */
function compressImageToDataUrl(file, maxWidth = 1200, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 2_400_000) {
          reject(new Error('Compressed image is still too large. Please pick a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminCampaigns() {
  const [campaigns, setCampaigns] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [updateTarget, setUpdateTarget] = useState(null);
  const [updateForm, setUpdateForm] = useState({ title: '', summary: '', amount_deployed: '0' });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState('');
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
    setImageError('');
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setImageError('');
    setForm({
      title: c.title,
      category: c.category,
      description: c.description,
      target_amount: String(c.target_amount),
      deadline: c.deadline,
      status: c.status,
      location: c.location || '',
      image_url: c.image_url || '',
      unit_cost: Number(c.unit_cost) > 0 ? String(c.unit_cost) : '',
      unit_label: c.unit_label || '',
    });
    setModalOpen(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError('');
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setImageError('Please select a PNG, JPG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setImageError('Original file must be under 10 MB.');
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setForm((f) => ({ ...f, image_url: dataUrl }));
    } catch (err) {
      setImageError(err.message);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setImageError('');
    const payload = {
      ...form,
      image_url: (form.image_url || '').trim(),
      unit_cost: form.unit_cost === '' ? 0 : Number(form.unit_cost),
      unit_label: (form.unit_label || '').trim(),
    };
    try {
      if (editing) {
        await apiFetch(`/campaigns/${editing.id}`, { method: 'PUT', body: payload });
        flash('Campaign updated successfully.');
      } else {
        await apiFetch('/campaigns', { method: 'POST', body: payload });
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
            <div key={c.id} className="card flex flex-col overflow-hidden">
              <div className="relative">
                <CampaignArt
                  imageKey={c.image_key}
                  imageUrl={c.image_url}
                  category={c.category}
                  alt={c.title}
                  className="h-36"
                />
                <div className="absolute right-3 top-3">
                  <Badge status={c.status} className="shadow-sm" />
                </div>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>Location: {c.location || '—'}</span>
                  <span>Due {formatDate(c.deadline)}</span>
                </div>

                <h3 className="mt-2 font-display text-lg font-semibold text-ink">{c.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{c.description}</p>

                {Number(c.unit_cost) > 0 && (
                  <div className="mt-2.5 inline-flex w-fit items-center gap-1.5 rounded-lg border border-warm-200 bg-warm-50 px-2.5 py-1 text-xs font-semibold text-warm-700">
                    <Utensils className="h-3.5 w-3.5" />
                    {formatINR(c.unit_cost)} / {c.unit_label || 'one-time meal or work'}
                  </div>
                )}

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

                <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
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
          {/* Expense for One-Time Meal or Work */}
          <div className="rounded-xl border border-warm-200 bg-warm-50/60 p-4">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-warm-700">
              <Utensils className="h-3.5 w-3.5" /> Expense for One-Time Meal or Work
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="campaign-unit-cost" className="label-text">Cost per Meal / Work (₹)</label>
                <input
                  id="campaign-unit-cost"
                  type="number"
                  min="0"
                  step="1"
                  className="input-field"
                  value={form.unit_cost}
                  onChange={(e) => setForm({ ...form, unit_cost: e.target.value })}
                  placeholder="e.g., 50 or 500"
                />
              </div>
              <div>
                <label htmlFor="campaign-unit-label" className="label-text">What It Covers</label>
                <input
                  id="campaign-unit-label"
                  type="text"
                  maxLength={100}
                  className="input-field"
                  value={form.unit_label}
                  onChange={(e) => setForm({ ...form, unit_label: e.target.value })}
                  placeholder="e.g., one-time meal, school kit, work day"
                />
              </div>
            </div>
            {Number(form.unit_cost) > 0 && (
              <p className="mt-2 text-xs text-warm-700">
                Shown to donors as: <strong>{formatINR(form.unit_cost)} / {form.unit_label || 'one-time meal or work'}</strong>
              </p>
            )}
          </div>

          {/* Campaign Cover Image */}
          <div className="rounded-xl border border-line bg-canvas p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="campaign-image-url" className="label-text !mb-0 flex items-center gap-1.5">
                <ImagePlus className="h-3.5 w-3.5 text-brand-700" /> Campaign Image
              </label>
              <label className="btn-secondary cursor-pointer !py-1 !px-3 text-xs">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                {uploadingImage ? 'Compressing...' : 'Upload Photo'}
              </label>
            </div>
            <input
              id="campaign-image-url"
              type="text"
              className="input-field"
              value={form.image_url?.startsWith('data:') ? '' : form.image_url}
              onChange={(e) => {
                setImageError('');
                setForm({ ...form, image_url: e.target.value });
              }}
              placeholder={
                form.image_url?.startsWith('data:')
                  ? 'Uploaded photo attached (enter URL to replace)'
                  : 'Paste https:// image URL or click Upload Photo'
              }
            />
            {imageError && <p className="mt-1.5 text-xs font-medium text-rose-700">{imageError}</p>}
            {form.image_url && (
              <div className="relative mt-3 overflow-hidden rounded-xl border border-line">
                <img
                  src={form.image_url}
                  alt="Campaign preview"
                  className="h-36 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, image_url: '' })}
                  className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-black/65 px-2.5 py-1 text-xs font-semibold text-white hover:bg-black/80"
                >
                  <X className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="label-text">Description</label>
            <textarea rows={4} required className="input-field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <button type="submit" disabled={uploadingImage} className="btn-primary w-full">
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
