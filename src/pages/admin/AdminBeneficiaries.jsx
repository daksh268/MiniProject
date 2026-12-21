import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  PackageCheck,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import { apiFetch } from '../../lib/api.js';
import { formatDate, formatINR, todayISO } from '../../lib/format.js';

export default function AdminBeneficiaries() {
  const [tab, setTab] = useState('beneficiaries');
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [distributions, setDistributions] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [benModal, setBenModal] = useState(false);
  const [benForm, setBenForm] = useState({
    full_name: '', id_reference: '', contact: '', location: '', household_size: 4, vulnerability_group: 'Low-Income Household', notes: '',
  });
  const [aidModal, setAidModal] = useState(false);
  const [aidForm, setAidForm] = useState({
    beneficiary_id: '', campaign_id: '', aid_category: 'School Kits', quantity: 1, unit: 'Kit', estimated_value: 2500, distribution_date: todayISO(), notes: '',
  });

  const load = async () => {
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const [b, d, c] = await Promise.all([
        apiFetch(`/beneficiaries${qs}`),
        apiFetch('/beneficiaries/distributions'),
        apiFetch('/public/campaigns'),
      ]);
      setBeneficiaries(b.beneficiaries);
      setDistributions(d.distributions);
      setCampaigns(c.campaigns);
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

  const handleAddBen = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/beneficiaries', { method: 'POST', body: benForm });
      setBenModal(false);
      setBenForm({ full_name: '', id_reference: '', contact: '', location: '', household_size: 4, vulnerability_group: 'Low-Income Household', notes: '' });
      load();
      flash('Confidential beneficiary record added.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteBen = async (b) => {
    if (!window.confirm(`Delete beneficiary ${b.code} (${b.full_name}) and linked aid records?`)) return;
    try {
      await apiFetch(`/beneficiaries/${b.id}`, { method: 'DELETE' });
      load();
      flash('Beneficiary record deleted.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddAid = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/beneficiaries/distributions', {
        method: 'POST',
        body: {
          ...aidForm,
          beneficiary_id: Number(aidForm.beneficiary_id),
          campaign_id: aidForm.campaign_id ? Number(aidForm.campaign_id) : null,
        },
      });
      setAidModal(false);
      load();
      setTab('aid');
      flash('Aid distribution recorded with campaign fund traceability.');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout
      title="Beneficiaries & Aid Distribution Tracking"
      subtitle="Confidential database restricted to Admin & Staff, linked to funding campaigns (FR-5)."
      actions={
        <>
          <button onClick={() => setBenModal(true)} className="btn-secondary">
            <Plus className="h-4 w-4" /> Add Beneficiary
          </button>
          <button onClick={() => setAidModal(true)} className="btn-primary">
            <PackageCheck className="h-4 w-4" /> Record Aid Delivery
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex gap-2">
          <button onClick={() => setTab('beneficiaries')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === 'beneficiaries' ? 'bg-brand-700 text-white' : 'border border-line bg-white text-muted'}`}>
            Beneficiaries ({beneficiaries.length})
          </button>
          <button onClick={() => setTab('aid')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === 'aid' ? 'bg-brand-700 text-white' : 'border border-line bg-white text-muted'}`}>
            Campaign-Linked Aid Logs ({distributions.length})
          </button>
        </div>

        {tab === 'beneficiaries' && (
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              className="input-field pl-9 !py-2"
              placeholder="Search name, code, location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
            />
          </div>
        )}
      </div>

      {tab === 'beneficiaries' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Code</th>
                <th className="table-th">Beneficiary</th>
                <th className="table-th">Masked ID</th>
                <th className="table-th">Location</th>
                <th className="table-th">Group</th>
                <th className="table-th">Total Aid</th>
                <th className="table-th text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {beneficiaries.map((b) => (
                <tr key={b.id} className="hover:bg-canvas/60">
                  <td className="table-td font-mono text-xs font-bold text-brand-800">{b.code}</td>
                  <td className="table-td">
                    <p className="font-semibold text-ink">{b.full_name}</p>
                    <p className="text-xs text-muted">{b.contact} • Household of {b.household_size}</p>
                  </td>
                  <td className="table-td font-mono text-xs">{b.id_reference}</td>
                  <td className="table-td text-xs">{b.location}</td>
                  <td className="table-td"><Badge status="upcoming">{b.vulnerability_group}</Badge></td>
                  <td className="table-td text-xs font-semibold">
                    {formatINR(b.total_aid_value)} <span className="text-muted font-normal">({b.aid_count} logs)</span>
                  </td>
                  <td className="table-td text-right">
                    <button onClick={() => handleDeleteBen(b)} className="btn-ghost !py-1.5 !px-2 text-rose-600 hover:bg-rose-50">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'aid' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Date</th>
                <th className="table-th">Beneficiary</th>
                <th className="table-th">Aid Category</th>
                <th className="table-th">Funding Campaign</th>
                <th className="table-th">Recorded By</th>
                <th className="table-th text-right">Est. Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {distributions.map((ad) => (
                <tr key={ad.id} className="hover:bg-canvas/60">
                  <td className="table-td text-xs text-muted">{formatDate(ad.distribution_date)}</td>
                  <td className="table-td">
                    <p className="font-semibold text-ink">{ad.beneficiary_name}</p>
                    <p className="font-mono text-[11px] text-muted">{ad.beneficiary_code}</p>
                  </td>
                  <td className="table-td">
                    <p className="font-medium text-ink">{ad.aid_category}</p>
                    <p className="text-xs text-muted">{ad.quantity} {ad.unit}</p>
                  </td>
                  <td className="table-td font-medium text-brand-800">
                    {ad.campaign_title || 'General NGO Fund'}
                  </td>
                  <td className="table-td text-xs text-muted">{ad.recorded_by_name}</td>
                  <td className="table-td text-right font-bold text-ink">{formatINR(ad.estimated_value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={benModal} onClose={() => setBenModal(false)} title="Add Confidential Beneficiary">
        <form onSubmit={handleAddBen} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label-text">Full Name</label><input required className="input-field" value={benForm.full_name} onChange={(e) => setBenForm({ ...benForm, full_name: e.target.value })} /></div>
            <div><label className="label-text">Masked ID Reference</label><input required className="input-field" placeholder="AAD-XXXX-1234" value={benForm.id_reference} onChange={(e) => setBenForm({ ...benForm, id_reference: e.target.value })} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label-text">Contact</label><input required className="input-field" value={benForm.contact} onChange={(e) => setBenForm({ ...benForm, contact: e.target.value })} /></div>
            <div><label className="label-text">Household Size</label><input type="number" min="1" className="input-field" value={benForm.household_size} onChange={(e) => setBenForm({ ...benForm, household_size: e.target.value })} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label-text">Location</label><input required className="input-field" value={benForm.location} onChange={(e) => setBenForm({ ...benForm, location: e.target.value })} /></div>
            <div><label className="label-text">Group / Category</label><input required className="input-field" value={benForm.vulnerability_group} onChange={(e) => setBenForm({ ...benForm, vulnerability_group: e.target.value })} /></div>
          </div>
          <div><label className="label-text">Confidential Notes</label><textarea rows={2} className="input-field" value={benForm.notes} onChange={(e) => setBenForm({ ...benForm, notes: e.target.value })} /></div>
          <button type="submit" className="btn-primary w-full">Save Beneficiary Record</button>
        </form>
      </Modal>

      <Modal open={aidModal} onClose={() => setAidModal(false)} title="Record Aid Delivery (Linked to Campaign)">
        <form onSubmit={handleAddAid} className="space-y-4">
          <div>
            <label className="label-text">Beneficiary</label>
            <select required className="input-field" value={aidForm.beneficiary_id} onChange={(e) => setAidForm({ ...aidForm, beneficiary_id: e.target.value })}>
              <option value="">Select beneficiary...</option>
              {beneficiaries.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.full_name}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Funding Campaign Source</label>
            <select className="input-field" value={aidForm.campaign_id} onChange={(e) => setAidForm({ ...aidForm, campaign_id: e.target.value })}>
              <option value="">General NGO Fund</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label-text">Aid Category</label><input required className="input-field" value={aidForm.aid_category} onChange={(e) => setAidForm({ ...aidForm, aid_category: e.target.value })} /></div>
            <div><label className="label-text">Date</label><input type="date" required className="input-field" value={aidForm.distribution_date} onChange={(e) => setAidForm({ ...aidForm, distribution_date: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="label-text">Qty</label><input type="number" step="0.5" min="0.5" required className="input-field" value={aidForm.quantity} onChange={(e) => setAidForm({ ...aidForm, quantity: e.target.value })} /></div>
            <div><label className="label-text">Unit</label><input required className="input-field" value={aidForm.unit} onChange={(e) => setAidForm({ ...aidForm, unit: e.target.value })} /></div>
            <div><label className="label-text">Value (₹)</label><input type="number" min="0" required className="input-field" value={aidForm.estimated_value} onChange={(e) => setAidForm({ ...aidForm, estimated_value: e.target.value })} /></div>
          </div>
          <div><label className="label-text">Notes</label><textarea rows={2} className="input-field" value={aidForm.notes} onChange={(e) => setAidForm({ ...aidForm, notes: e.target.value })} /></div>
          <button type="submit" className="btn-primary w-full">Save Aid Distribution</button>
        </form>
      </Modal>
    </Layout>
  );
}
