import React, { useEffect, useState } from 'react';
import {
  Award,
  CalendarPlus,
  CheckCircle2,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import CertificateModal from '../../components/CertificateModal.jsx';
import { apiFetch } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';

export default function AdminVolunteers() {
  const [tab, setTab] = useState('volunteers');
  const [volunteers, setVolunteers] = useState([]);
  const [events, setEvents] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [roster, setRoster] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [eventModal, setEventModal] = useState(false);
  const [eventForm, setEventForm] = useState({
    title: '', campaign_id: '', description: '', event_date: '2027-01-25', event_time: '09:00 AM', location: '', capacity: 25, status: 'upcoming',
  });

  const [assignModal, setAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({ volunteer_id: '', assigned_task: '' });

  const [certificate, setCertificate] = useState(null);

  const load = async () => {
    try {
      const [v, e, c] = await Promise.all([
        apiFetch('/volunteers'),
        apiFetch('/events'),
        apiFetch('/public/campaigns'),
      ]);
      setVolunteers(v.volunteers);
      setEvents(e.events);
      setCampaigns(c.campaigns);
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

  const setApproval = async (userId, status) => {
    setError('');
    try {
      await apiFetch(`/volunteers/${userId}/approval`, {
        method: 'PATCH',
        body: { approval_status: status },
      });
      flash(`Volunteer marked ${status}.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch('/events', {
        method: 'POST',
        body: {
          ...eventForm,
          campaign_id: eventForm.campaign_id ? Number(eventForm.campaign_id) : null,
        },
      });
      setEventModal(false);
      setEventForm({ title: '', campaign_id: '', description: '', event_date: '2027-01-25', event_time: '09:00 AM', location: '', capacity: 25, status: 'upcoming' });
      await load();
      setSelectedEventId(res.event.id);
      setTab('events');
      flash('Field event created.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAssignTask = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch(`/events/${selectedEventId}/assign`, {
        method: 'POST',
        body: {
          volunteer_id: Number(assignForm.volunteer_id),
          assigned_task: assignForm.assigned_task,
        },
      });
      setAssignModal(false);
      setAssignForm({ volunteer_id: '', assigned_task: '' });
      const res = await apiFetch(`/events/${selectedEventId}/roster`);
      setRoster(res.roster);
      load();
      flash('Volunteer assigned to task.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAttendance = async (reg, status, hours) => {
    setError('');
    try {
      await apiFetch(`/events/registrations/${reg.id}/attendance`, {
        method: 'PATCH',
        body: { attendance_status: status, hours_logged: Number(hours), assigned_task: reg.assigned_task },
      });
      const res = await apiFetch(`/events/${selectedEventId}/roster`);
      setRoster(res.roster);
      load();
      flash(`Updated attendance & verified hours for ${reg.volunteer_name}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const openCert = async (regId) => {
    try {
      const res = await apiFetch(`/events/registrations/${regId}/certificate`);
      setCertificate(res);
    } catch (err) {
      setError(err.message);
    }
  };

  const approvedVols = volunteers.filter((v) => v.approval_status === 'approved');

  return (
    <Layout
      title="Volunteers, Events & Task Scheduling"
      subtitle="Approve volunteer applications, create field drives, assign tasks, and verify service hours (FR-4)."
      actions={
        <button onClick={() => setEventModal(true)} className="btn-primary">
          <CalendarPlus className="h-4 w-4" /> Create Field Event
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

      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        <button
          onClick={() => setTab('volunteers')}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === 'volunteers' ? 'bg-brand-700 text-white' : 'border border-line bg-white text-muted hover:text-ink'}`}
        >
          Volunteer Applications ({volunteers.length})
        </button>
        <button
          onClick={() => setTab('events')}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === 'events' ? 'bg-brand-700 text-white' : 'border border-line bg-white text-muted hover:text-ink'}`}
        >
          Events, Tasks &amp; Attendance ({events.length})
        </button>
      </div>

      {tab === 'volunteers' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Volunteer</th>
                <th className="table-th">Skills &amp; Interests</th>
                <th className="table-th">Availability</th>
                <th className="table-th">Service Record</th>
                <th className="table-th">Status</th>
                <th className="table-th text-right">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {volunteers.map((v) => (
                <tr key={v.id} className="hover:bg-canvas/60">
                  <td className="table-td">
                    <p className="font-semibold text-ink">{v.name}</p>
                    <p className="text-xs text-muted">{v.email} • {v.phone || '—'}</p>
                  </td>
                  <td className="table-td text-xs">
                    <p className="font-medium text-ink">{v.skills || '—'}</p>
                    <p className="text-muted">{v.interests || '—'}</p>
                  </td>
                  <td className="table-td text-xs text-muted">{v.availability || '—'}</td>
                  <td className="table-td text-xs">
                    <strong>{v.verified_hours} hrs</strong> • {v.events_attended} drives
                  </td>
                  <td className="table-td"><Badge status={v.approval_status || 'pending'} /></td>
                  <td className="table-td text-right">
                    <div className="flex justify-end gap-1.5">
                      {v.approval_status !== 'approved' && (
                        <button onClick={() => setApproval(v.id, 'approved')} className="btn-primary !py-1.5 !px-2.5 text-xs">
                          <UserCheck className="h-3.5 w-3.5" /> Approve
                        </button>
                      )}
                      {v.approval_status !== 'rejected' && (
                        <button onClick={() => setApproval(v.id, 'rejected')} className="btn-ghost !py-1.5 !px-2.5 text-xs text-rose-700 hover:bg-rose-50">
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'events' && (
        <div className="mt-4 space-y-4">
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <select
              className="input-field max-w-lg"
              value={selectedEventId || ''}
              onChange={(e) => setSelectedEventId(Number(e.target.value))}
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} — {formatDate(ev.event_date)} ({ev.registered_count}/{ev.capacity}) [{ev.status}]
                </option>
              ))}
            </select>
            <button onClick={() => setAssignModal(true)} disabled={!selectedEventId} className="btn-secondary">
              <UserPlus className="h-4 w-4" /> Assign Volunteer Task
            </button>
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[780px]">
              <thead className="border-b border-line bg-canvas">
                <tr>
                  <th className="table-th">Volunteer</th>
                  <th className="table-th">Assigned Task</th>
                  <th className="table-th">Attendance</th>
                  <th className="table-th">Hours</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {roster.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-muted">
                      No volunteers assigned to this event yet.
                    </td>
                  </tr>
                ) : (
                  roster.map((reg) => (
                    <AdminRosterRow
                      key={reg.id}
                      reg={reg}
                      onSave={handleAttendance}
                      onCert={openCert}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Event Modal */}
      <Modal open={eventModal} onClose={() => setEventModal(false)} title="Create Field Event / Drive" size="lg">
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label className="label-text">Event Title</label>
            <input required className="input-field" value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Linked Campaign</label>
              <select className="input-field" value={eventForm.campaign_id} onChange={(e) => setEventForm({ ...eventForm, campaign_id: e.target.value })}>
                <option value="">General NGO Drive</option>
                {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Location</label>
              <input required className="input-field" value={eventForm.location} onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label-text">Event Date</label>
              <input type="date" required className="input-field" value={eventForm.event_date} onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Time</label>
              <input required className="input-field" value={eventForm.event_time} onChange={(e) => setEventForm({ ...eventForm, event_time: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Capacity</label>
              <input type="number" min="1" required className="input-field" value={eventForm.capacity} onChange={(e) => setEventForm({ ...eventForm, capacity: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label-text">Description</label>
            <textarea rows={3} required className="input-field" value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">Publish Event</button>
        </form>
      </Modal>

      {/* Assign Volunteer Task Modal */}
      <Modal open={assignModal} onClose={() => setAssignModal(false)} title="Assign Volunteer to Task" size="sm">
        <form onSubmit={handleAssignTask} className="space-y-4">
          <div>
            <label className="label-text">Approved Volunteer</label>
            <select required className="input-field" value={assignForm.volunteer_id} onChange={(e) => setAssignForm({ ...assignForm, volunteer_id: e.target.value })}>
              <option value="">Select volunteer...</option>
              {approvedVols.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.skills || 'General'})</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Assigned Task</label>
            <input required className="input-field" placeholder="e.g., Medical Registration Desk Lead" value={assignForm.assigned_task} onChange={(e) => setAssignForm({ ...assignForm, assigned_task: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">Assign Task</button>
        </form>
      </Modal>

      <CertificateModal data={certificate} onClose={() => setCertificate(null)} />
    </Layout>
  );
}

function AdminRosterRow({ reg, onSave, onCert }) {
  const [status, setStatus] = useState(reg.attendance_status);
  const [hours, setHours] = useState(reg.hours_logged || 0);

  useEffect(() => {
    setStatus(reg.attendance_status);
    setHours(reg.hours_logged || 0);
  }, [reg]);

  return (
    <tr className="hover:bg-canvas/60">
      <td className="table-td">
        <p className="font-semibold text-ink">{reg.volunteer_name}</p>
        <p className="text-xs text-muted">{reg.skills || '—'}</p>
      </td>
      <td className="table-td text-sm font-medium text-brand-800">{reg.assigned_task}</td>
      <td className="table-td">
        <select className="input-field !py-1.5 text-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="registered">Registered</option>
          <option value="present">Present</option>
          <option value="absent">Absent</option>
          <option value="excused">Excused</option>
        </select>
      </td>
      <td className="table-td">
        <input type="number" step="0.5" min="0" className="input-field w-20 !py-1.5 text-xs" value={hours} onChange={(e) => setHours(e.target.value)} />
      </td>
      <td className="table-td text-right">
        <div className="flex justify-end gap-2">
          <button onClick={() => onSave(reg, status, hours)} className="btn-primary !py-1.5 !px-3 text-xs">
            Save
          </button>
          {reg.certificate_code && (
            <button onClick={() => onCert(reg.id)} className="btn-secondary !py-1.5 !px-2.5 text-xs" title="View Certificate">
              <Award className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
