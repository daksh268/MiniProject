import React, { useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Save,
  UserCheck,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import StatCard from '../../components/StatCard.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import CertificateModal from '../../components/CertificateModal.jsx';
import { apiFetch } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { formatDate } from '../../lib/format.js';

export default function VolunteerPortal() {
  const { user, refreshUser } = useAuth();
  const [profileData, setProfileData] = useState({ profile: null, stats: {} });
  const [events, setEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [form, setForm] = useState({ skills: '', availability: '', interests: '', bio: '', phone: '' });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [logModal, setLogModal] = useState(null);
  const [hoursInput, setHoursInput] = useState('4');
  const [notesInput, setNotesInput] = useState('');
  const [certificate, setCertificate] = useState(null);

  const load = async () => {
    try {
      const [me, ev, regs] = await Promise.all([
        apiFetch('/volunteers/me'),
        apiFetch('/events'),
        apiFetch('/events/my/registrations'),
      ]);
      setProfileData(me);
      setEvents(ev.events);
      setRegistrations(regs.registrations);
      setForm({
        skills: me.profile?.skills || '',
        availability: me.profile?.availability || '',
        interests: me.profile?.interests || '',
        bio: me.profile?.bio || '',
        phone: user?.phone || '',
      });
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

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiFetch('/volunteers/me', { method: 'PUT', body: form });
      await refreshUser();
      await load();
      flash('Volunteer profile saved successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRegister = async (eventId) => {
    setError('');
    try {
      await apiFetch(`/events/${eventId}/register`, { method: 'POST' });
      await load();
      flash('Successfully registered for the NGO drive!');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmitHours = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch(`/events/registrations/${logModal.id}/log-hours`, {
        method: 'PATCH',
        body: { hours_logged: Number(hoursInput), volunteer_notes: notesInput },
      });
      setLogModal(null);
      await load();
      flash('Volunteer hours submitted for coordinator verification.');
    } catch (err) {
      setError(err.message);
    }
  };

  const openCertificate = async (regId) => {
    try {
      const res = await apiFetch(`/events/registrations/${regId}/certificate`);
      setCertificate(res);
    } catch (err) {
      setError(err.message);
    }
  };

  const approval = profileData.profile?.approval_status || 'pending';

  return (
    <Layout
      title={`Volunteer Portal — ${user?.name?.split(' ')[0]}`}
      subtitle="Register for field drives, view assigned tasks, log service hours, and download certificates."
      actions={<Badge status={approval}>Application: {approval}</Badge>}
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

      {approval === 'pending' && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Application Pending Approval:</strong> Keep your skills &amp; availability up to date below. Once an administrator approves your profile, you can register for upcoming NGO drives.
        </div>
      )}
      {approval === 'rejected' && (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <strong>Application Not Approved:</strong> Please reach out to the NGO administrator or update your profile details.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Events Registered" value={profileData.stats?.events_registered || 0} icon={CalendarCheck} tone="brand" />
        <StatCard label="Events Attended" value={profileData.stats?.events_attended || 0} icon={UserCheck} tone="emerald" />
        <StatCard
          label="Verified Hours"
          value={`${profileData.stats?.verified_hours || 0} hrs`}
          hint={profileData.stats?.pending_hours ? `${profileData.stats.pending_hours} hrs awaiting review` : 'Confirmed by staff'}
          icon={Clock}
          tone="warm"
        />
        <StatCard label="Certificates Earned" value={profileData.stats?.certificates_earned || 0} icon={Award} tone="sky" />
      </div>

      {/* My Registrations, Assigned Tasks & Certificates */}
      <section className="card mt-6 overflow-hidden">
        <div className="border-b border-line px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            My Assigned Tasks, Hours &amp; Certificates
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Event / Drive</th>
                <th className="table-th">Assigned Task</th>
                <th className="table-th">Attendance</th>
                <th className="table-th">Hours</th>
                <th className="table-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {registrations.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-sm text-muted">
                    No event registrations yet. Browse upcoming drives below!
                  </td>
                </tr>
              ) : (
                registrations.map((r) => (
                  <tr key={r.id} className="hover:bg-canvas/60">
                    <td className="table-td">
                      <p className="font-semibold text-ink">{r.event_title}</p>
                      <p className="text-xs text-muted">
                        {formatDate(r.event_date)} • {r.location}
                      </p>
                    </td>
                    <td className="table-td font-medium text-brand-800">{r.assigned_task}</td>
                    <td className="table-td">
                      <Badge status={r.attendance_status} />
                    </td>
                    <td className="table-td">
                      <span className="font-semibold text-ink">{r.hours_logged} hrs</span>
                      <div className="mt-0.5">
                        <Badge status={r.hours_status} />
                      </div>
                    </td>
                    <td className="table-td text-right">
                      <div className="flex justify-end gap-2">
                        {r.hours_status !== 'verified' && (
                          <button
                            onClick={() => {
                              setLogModal(r);
                              setHoursInput(String(r.hours_logged || 4));
                              setNotesInput(r.volunteer_notes || '');
                            }}
                            className="btn-secondary !py-1.5 !px-3 text-xs"
                          >
                            Log Hours
                          </button>
                        )}
                        {r.certificate_code && (
                          <button
                            onClick={() => openCertificate(r.id)}
                            className="btn-primary !py-1.5 !px-3 text-xs"
                          >
                            <Award className="h-3.5 w-3.5" /> Certificate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Upcoming Events Registration */}
        <section className="card p-6 lg:col-span-7">
          <h2 className="font-display text-lg font-semibold text-ink">Upcoming Field Drives</h2>
          <p className="text-xs text-muted">Register to receive task assignments from coordinators.</p>
          <div className="mt-4 space-y-3">
            {events
              .filter((e) => e.status === 'upcoming')
              .map((ev) => {
                const isJoined = Boolean(ev.my_registration);
                const full = ev.registered_count >= ev.capacity;
                return (
                  <div key={ev.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-ink">{ev.title}</h3>
                        <p className="mt-1 text-xs text-muted">{ev.description}</p>
                        <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-muted">
                          <span className="flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5 text-brand-700" /> {formatDate(ev.event_date)} ({ev.event_time})
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-warm-500" /> {ev.location}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {isJoined ? (
                          <Badge status="approved">Registered</Badge>
                        ) : (
                          <button
                            disabled={approval !== 'approved' || full}
                            onClick={() => handleRegister(ev.id)}
                            className="btn-primary !py-1.5 !px-3.5 text-xs"
                          >
                            {full ? 'Full' : 'Register'}
                          </button>
                        )}
                        <p className="mt-1 text-[11px] text-muted">
                          {ev.registered_count}/{ev.capacity} volunteers
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>

        {/* Skills & Availability Profile Form (FR-4.1) */}
        <section className="card p-6 lg:col-span-5">
          <h2 className="font-display text-lg font-semibold text-ink">
            My Volunteer Profile
          </h2>
          <p className="text-xs text-muted">Keep skills and availability updated for task matching.</p>
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-3.5">
            <div>
              <label className="label-text">Skills</label>
              <input
                required
                className="input-field"
                value={form.skills}
                onChange={(e) => setForm({ ...form, skills: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Availability</label>
              <input
                required
                className="input-field"
                value={form.availability}
                onChange={(e) => setForm({ ...form, availability: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Areas of Interest</label>
              <input
                required
                className="input-field"
                value={form.interests}
                onChange={(e) => setForm({ ...form, interests: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Phone Number</label>
              <input
                className="input-field"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Bio / Notes</label>
              <textarea
                rows={3}
                className="input-field"
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </div>
            <button type="submit" disabled={saving} className="btn-primary w-full">
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Volunteer Profile'}
            </button>
          </form>
        </section>
      </div>

      <Modal
        open={Boolean(logModal)}
        onClose={() => setLogModal(null)}
        title="Log Volunteer Service Hours"
        subtitle={logModal?.event_title}
        size="sm"
      >
        <form onSubmit={handleSubmitHours} className="space-y-4">
          <div>
            <label className="label-text">Hours Completed</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="24"
              required
              className="input-field"
              value={hoursInput}
              onChange={(e) => setHoursInput(e.target.value)}
            />
          </div>
          <div>
            <label className="label-text">Activity Summary / Notes</label>
            <textarea
              rows={3}
              className="input-field"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="Briefly describe tasks completed..."
            />
          </div>
          <button type="submit" className="btn-primary w-full">
            Submit Hours for Verification
          </button>
        </form>
      </Modal>

      <CertificateModal data={certificate} onClose={() => setCertificate(null)} />
    </Layout>
  );
}
