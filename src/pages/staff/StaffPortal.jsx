import React, { useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  HeartHandshake,
  PackageCheck,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import StatCard from '../../components/StatCard.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import { apiFetch } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { formatDate, formatINR, todayISO } from '../../lib/format.js';

export default function StaffPortal() {
  const { user } = useAuth();
  const [tab, setTab] = useState('aid');
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [distributions, setDistributions] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [roster, setRoster] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Modals
  const [benModal, setBenModal] = useState(false);
  const [benForm, setBenForm] = useState({
    full_name: '', id_reference: '', contact: '', location: '', household_size: 4, vulnerability_group: 'Low-Income Household', notes: '',
  });
  const [aidModal, setAidModal] = useState(false);
  const [aidForm, setAidForm] = useState({
    beneficiary_id: '', campaign_id: '', event_id: '', aid_category: 'Food Rations', quantity: 1, unit: 'Kit', estimated_value: 2500, distribution_date: todayISO(), notes: '',
  });

  const load = async () => {
    try {
      const [b, d, c, e] = await Promise.all([
        apiFetch('/beneficiaries'),
        apiFetch('/beneficiaries/distributions'),
        apiFetch('/public/campaigns'),
        apiFetch('/events'),
      ]);
      setBeneficiaries(b.beneficiaries);
      setDistributions(d.distributions);
      setCampaigns(c.campaigns);
      setEvents(e.events);
      if (e.events.length && !selectedEventId) {
        setSelectedEventId(e.events[0].id);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!selectedEventId) return;
    apiFetch(`/events/${selectedEventId}/roster`)
      .then((res) => setRoster(res.roster))
      .catch((err) => setError(err.message));
  }, [selectedEventId]);

  const flash = (msg) => {
    setMessage(msg);
    setTimeout(() => setMessage(''), 4000);
  };

  const handleCreateBeneficiary = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/beneficiaries', { method: 'POST', body: benForm });
      setBenModal(false);
      setBenForm({ full_name: '', id_reference: '', contact: '', location: '', household_size: 4, vulnerability_group: 'Low-Income Household', notes: '' });
      await load();
      flash('Beneficiary record added securely.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRecordAid = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/beneficiaries/distributions', {
        method: 'POST',
        body: {
          ...aidForm,
          beneficiary_id: Number(aidForm.beneficiary_id),
          campaign_id: aidForm.campaign_id ? Number(aidForm.campaign_id) : null,
          event_id: aidForm.event_id ? Number(aidForm.event_id) : null,
        },
      });
      setAidModal(false);
      await load();
      flash('Aid distribution logged and linked to funding campaign.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdateAttendance = async (reg, status, hours) => {
    setError('');
    try {
      await apiFetch(`/events/registrations/${reg.id}/attendance`, {
        method: 'PATCH',
        body: {
          attendance_status: status,
          hours_logged: Number(hours),
          assigned_task: reg.assigned_task,
        },
      });
      const res = await apiFetch(`/events/${selectedEventId}/roster`);
      setRoster(res.roster);
      flash(`Updated attendance & hours for ${reg.volunteer_name}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout
      title={`Field Coordinator View — ${user?.name?.split(' ')[0]}`}
      subtitle="Manage beneficiary aid delivery (linked to campaigns) and volunteer event attendance."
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
      <div className="mb-5 flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-700" />
        <span>
          <strong>Role Isolation Active (NFR 4.1):</strong> Coordinator accounts manage field operations &amp; attendance. Donor payment records and admin financial ledgers are strictly restricted.
        </span>
      </div>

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

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Registered Beneficiaries" value={beneficiaries.length} icon={HeartHandshake} tone="brand" />
        <StatCard label="Aid Deliveries Logged" value={distributions.length} icon={PackageCheck} tone="warm" />
        <StatCard label="Active / Upcoming Drives" value={events.filter((e) => e.status === 'upcoming').length} icon={CalendarCheck} tone="emerald" />
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-line pb-3">
        {[
          { id: 'aid', label: 'Field Distribution Logs', icon: PackageCheck },
          { id: 'beneficiaries', label: 'Beneficiary Registry', icon: HeartHandshake },
          { id: 'attendance', label: 'Event Attendance & Hours', icon: Users },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                tab === t.id ? 'bg-brand-700 text-white' : 'bg-white text-muted border border-line hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'aid' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Date</th>
                <th className="table-th">Beneficiary</th>
                <th className="table-th">Aid Delivered</th>
                <th className="table-th">Funding Campaign (Traceability)</th>
                <th className="table-th">Est. Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {distributions.map((ad) => (
                <tr key={ad.id} className="hover:bg-canvas/60">
                  <td className="table-td text-xs text-muted">{formatDate(ad.distribution_date)}</td>
                  <td className="table-td">
                    <p className="font-semibold text-ink">{ad.beneficiary_name}</p>
                    <p className="font-mono text-[11px] text-muted">{ad.beneficiary_code} • {ad.beneficiary_location}</p>
                  </td>
                  <td className="table-td">
                    <p className="font-medium text-ink">{ad.aid_category}</p>
                    <p className="text-xs text-muted">{ad.quantity} {ad.unit}</p>
                  </td>
                  <td className="table-td text-brand-800 font-medium">
                    {ad.campaign_title || 'General NGO Fund'}
                  </td>
                  <td className="table-td font-semibold">{formatINR(ad.estimated_value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'beneficiaries' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Code</th>
                <th className="table-th">Beneficiary</th>
                <th className="table-th">ID Reference</th>
                <th className="table-th">Location</th>
                <th className="table-th">Category</th>
                <th className="table-th">Aid Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {beneficiaries.map((b) => (
                <tr key={b.id} className="hover:bg-canvas/60">
                  <td className="table-td font-mono text-xs font-bold text-brand-800">{b.code}</td>
                  <td className="table-td">
                    <p className="font-semibold text-ink">{b.full_name}</p>
                    <p className="text-xs text-muted">{b.contact} • Household: {b.household_size}</p>
                  </td>
                  <td className="table-td font-mono text-xs">{b.id_reference}</td>
                  <td className="table-td text-xs">{b.location}</td>
                  <td className="table-td"><Badge status="upcoming">{b.vulnerability_group}</Badge></td>
                  <td className="table-td text-xs font-semibold">
                    {b.aid_count} deliveries ({formatINR(b.total_aid_value)})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="mt-4 space-y-4">
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <label className="text-sm font-semibold text-ink">Select Event / Drive:</label>
            <select
              className="input-field max-w-md"
              value={selectedEventId || ''}
              onChange={(e) => setSelectedEventId(Number(e.target.value))}
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({formatDate(ev.event_date)}) — {ev.status}
                </option>
              ))}
            </select>
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[740px]">
              <thead className="border-b border-line bg-canvas">
                <tr>
                  <th className="table-th">Volunteer</th>
                  <th className="table-th">Assigned Task</th>
                  <th className="table-th">Attendance</th>
                  <th className="table-th">Hours Logged</th>
                  <th className="table-th text-right">Mark Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {roster.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-muted">
                      No volunteers registered for this drive yet.
                    </td>
                  </tr>
                ) : (
                  roster.map((reg) => (
                    <AttendanceRow
                      key={reg.id}
                      reg={reg}
                      onSave={handleUpdateAttendance}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Beneficiary Modal */}
      <Modal open={benModal} onClose={() => setBenModal(false)} title="Add Confidential Beneficiary" size="md">
        <form onSubmit={handleCreateBeneficiary} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Full Name</label>
              <input required className="input-field" value={benForm.full_name} onChange={(e) => setBenForm({ ...benForm, full_name: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Masked ID Ref</label>
              <input required className="input-field" placeholder="AAD-XXXX-1234" value={benForm.id_reference} onChange={(e) => setBenForm({ ...benForm, id_reference: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Contact</label>
              <input required className="input-field" value={benForm.contact} onChange={(e) => setBenForm({ ...benForm, contact: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Household Size</label>
              <input type="number" min="1" className="input-field" value={benForm.household_size} onChange={(e) => setBenForm({ ...benForm, household_size: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Location</label>
              <input required className="input-field" value={benForm.location} onChange={(e) => setBenForm({ ...benForm, location: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Category</label>
              <input required className="input-field" value={benForm.vulnerability_group} onChange={(e) => setBenForm({ ...benForm, vulnerability_group: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label-text">Notes</label>
            <textarea rows={2} className="input-field" value={benForm.notes} onChange={(e) => setBenForm({ ...benForm, notes: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">Save Beneficiary</button>
        </form>
      </Modal>

      {/* Record Aid Delivery Modal */}
      <Modal open={aidModal} onClose={() => setAidModal(false)} title="Record Aid Distribution" subtitle="Link directly to funding campaign for end-to-end traceability (FR-5.2)." size="md">
        <form onSubmit={handleRecordAid} className="space-y-4">
          <div>
            <label className="label-text">Beneficiary</label>
            <select required className="input-field" value={aidForm.beneficiary_id} onChange={(e) => setAidForm({ ...aidForm, beneficiary_id: e.target.value })}>
              <option value="">Select beneficiary...</option>
              {beneficiaries.map((b) => (
                <option key={b.id} value={b.id}>{b.code} — {b.full_name} ({b.location})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Funding Campaign Source</label>
            <select className="input-field" value={aidForm.campaign_id} onChange={(e) => setAidForm({ ...aidForm, campaign_id: e.target.value })}>
              <option value="">General NGO Fund</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Aid Category</label>
              <input required className="input-field" value={aidForm.aid_category} onChange={(e) => setAidForm({ ...aidForm, aid_category: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Distribution Date</label>
              <input type="date" required className="input-field" value={aidForm.distribution_date} onChange={(e) => setAidForm({ ...aidForm, distribution_date: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label-text">Qty</label>
              <input type="number" step="0.5" min="0.5" required className="input-field" value={aidForm.quantity} onChange={(e) => setAidForm({ ...aidForm, quantity: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Unit</label>
              <input required className="input-field" value={aidForm.unit} onChange={(e) => setAidForm({ ...aidForm, unit: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Value (₹)</label>
              <input type="number" min="0" required className="input-field" value={aidForm.estimated_value} onChange={(e) => setAidForm({ ...aidForm, estimated_value: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label-text">Field Notes</label>
            <textarea rows={2} className="input-field" value={aidForm.notes} onChange={(e) => setAidForm({ ...aidForm, notes: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">Record Aid Delivery</button>
        </form>
      </Modal>
    </Layout>
  );
}

function AttendanceRow({ reg, onSave }) {
  const [status, setStatus] = useState(reg.attendance_status);
  const [hours, setHours] = useState(reg.hours_logged || 4);

  useEffect(() => {
    setStatus(reg.attendance_status);
    setHours(reg.hours_logged || 0);
  }, [reg]);

  return (
    <tr className="hover:bg-canvas/60">
      <td className="table-td">
        <p className="font-semibold text-ink">{reg.volunteer_name}</p>
        <p className="text-xs text-muted">{reg.volunteer_email}</p>
      </td>
      <td className="table-td text-sm">{reg.assigned_task}</td>
      <td className="table-td">
        <select
          className="input-field !py-1.5 text-xs"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="registered">Registered</option>
          <option value="present">Present</option>
          <option value="absent">Absent</option>
          <option value="excused">Excused</option>
        </select>
      </td>
      <td className="table-td">
        <input
          type="number"
          step="0.5"
          min="0"
          max="24"
          className="input-field w-24 !py-1.5 text-xs"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
        />
      </td>
      <td className="table-td text-right">
        <button
          onClick={() => onSave(reg, status, hours)}
          className="btn-primary !py-1.5 !px-3 text-xs"
        >
          Save &amp; Verify
        </button>
      </td>
    </tr>
  );
}
