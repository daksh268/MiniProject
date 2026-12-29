import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  Search,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import Layout from '../../components/Layout.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import { apiFetch, downloadFile } from '../../lib/api.js';
import { formatBytes, formatDateTime } from '../../lib/format.js';

export default function AdminSystem() {
  const [tab, setTab] = useState('backups');
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [backupState, setBackupState] = useState({ backups: [], intervalMinutes: 360, retentionCount: 20 });
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [userModal, setUserModal] = useState(false);
  const [userForm, setUserForm] = useState({ name: '', email: '', phone: '', password: '', role: 'staff' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [u, l, b] = await Promise.all([
        apiFetch('/admin/users'),
        apiFetch('/admin/audit-logs'),
        apiFetch('/admin/backups'),
      ]);
      setUsers(u.users);
      setAuditLogs(l.logs);
      setBackupState(b);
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

  const runBackup = async () => {
    setCreatingBackup(true);
    setError('');
    try {
      await apiFetch('/admin/backups', { method: 'POST' });
      await load();
      flash('Verified database snapshot backup created with SHA-256 checksum.');
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleProvision = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/admin/users', { method: 'POST', body: userForm });
      setUserModal(false);
      setUserForm({ name: '', email: '', phone: '', password: '', role: 'staff' });
      load();
      flash('New staff/admin account provisioned securely.');
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleStatus = async (u) => {
    const next = u.status === 'active' ? 'suspended' : 'active';
    try {
      await apiFetch(`/admin/users/${u.id}/status`, { method: 'PATCH', body: { status: next } });
      load();
      flash(`Account ${u.email} marked ${next}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout
      title="Staff, Audit Logs & Automated Backups"
      subtitle="RBAC user provisioning, immutable action trail, and database reliability snapshots (NFR 4.1 / 4.2)."
      actions={
        <>
          <button onClick={() => setUserModal(true)} className="btn-secondary">
            <UserPlus className="h-4 w-4" /> Provision Staff
          </button>
          <button onClick={runBackup} disabled={creatingBackup} className="btn-primary">
            <DatabaseBackup className="h-4 w-4" />
            {creatingBackup ? 'Creating Snapshot...' : 'Run Backup Now'}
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

      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        <button onClick={() => setTab('backups')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === 'backups' ? 'bg-brand-700 text-white' : 'border border-line bg-white text-muted'}`}>
          Database Backups ({backupState.backups.length})
        </button>
        <button onClick={() => setTab('users')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === 'users' ? 'bg-brand-700 text-white' : 'border border-line bg-white text-muted'}`}>
          Users &amp; RBAC ({users.length})
        </button>
        <button onClick={() => setTab('audit')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === 'audit' ? 'bg-brand-700 text-white' : 'border border-line bg-white text-muted'}`}>
          Security Audit Trail ({auditLogs.length})
        </button>
      </div>

      {tab === 'backups' && (
        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-xs text-brand-900">
            <strong>Automated Backup Schedule (NFR 4.2):</strong> Snapshots run automatically every{' '}
            <strong>{backupState.intervalMinutes} minutes</strong> (retaining the latest{' '}
            <strong>{backupState.retentionCount}</strong> verified SQLite copies with SHA-256 checksums) to ensure zero loss of donation &amp; ledger records.
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[740px]">
              <thead className="border-b border-line bg-canvas">
                <tr>
                  <th className="table-th">Snapshot Filename</th>
                  <th className="table-th">Trigger</th>
                  <th className="table-th">Size</th>
                  <th className="table-th">SHA-256 Integrity</th>
                  <th className="table-th">Created</th>
                  <th className="table-th text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {backupState.backups.map((b) => (
                  <tr key={b.id} className="hover:bg-canvas/60">
                    <td className="table-td font-mono text-xs font-semibold text-ink">{b.filename}</td>
                    <td className="table-td"><Badge status={b.trigger_type} /></td>
                    <td className="table-td text-xs">{formatBytes(b.size_bytes)}</td>
                    <td className="table-td font-mono text-[11px] text-muted">{b.sha256.slice(0, 16)}...</td>
                    <td className="table-td text-xs text-muted">{formatDateTime(b.created_at)}</td>
                    <td className="table-td text-right">
                      <button
                        onClick={() => downloadFile(`/admin/backups/${b.id}/download`, b.filename)}
                        className="btn-secondary !py-1.5 !px-3 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" /> .sqlite
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (() => {
        const counts = {
          all: users.length,
          admin: users.filter((u) => u.role === 'admin').length,
          volunteer: users.filter((u) => u.role === 'volunteer').length,
          staff: users.filter((u) => u.role === 'staff').length,
          donor: users.filter((u) => u.role === 'donor').length,
        };
        const q = userSearch.trim().toLowerCase();
        const filteredUsers = users.filter((u) => {
          const matchRole = roleFilter === 'all' || u.role === roleFilter;
          const matchQuery =
            !q ||
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            String(u.phone || '').toLowerCase().includes(q);
          return matchRole && matchQuery;
        });

        return (
          <div className="mt-4 space-y-3">
            {/* Role Filter Pills + Search */}
            <div className="card flex flex-wrap items-center justify-between gap-3 p-3.5">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'admin', label: 'Admin' },
                  { id: 'volunteer', label: 'Volunteer' },
                  { id: 'staff', label: 'Staff' },
                  { id: 'donor', label: 'Donor' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRoleFilter(opt.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                      roleFilter === opt.id
                        ? 'border-brand-700 bg-brand-700 text-white shadow-sm'
                        : 'border-line bg-white text-muted hover:border-brand-300 hover:text-ink'
                    }`}
                  >
                    {opt.label} ({counts[opt.id]})
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  className="input-field pl-9 !py-2"
                  placeholder="Search name, email or phone..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="card overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead className="border-b border-line bg-canvas">
                  <tr>
                    <th className="table-th">Name</th>
                    <th className="table-th">Email</th>
                    <th className="table-th">Role</th>
                    <th className="table-th">Status</th>
                    <th className="table-th">Created</th>
                    <th className="table-th text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-sm text-muted">
                        No users match the selected role filter or search.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-canvas/60">
                        <td className="table-td font-semibold text-ink">{u.name}</td>
                        <td className="table-td text-xs text-muted">{u.email}</td>
                        <td className="table-td"><Badge status={u.role} /></td>
                        <td className="table-td"><Badge status={u.status} /></td>
                        <td className="table-td text-xs text-muted">{formatDateTime(u.created_at)}</td>
                        <td className="table-td text-right">
                          <button onClick={() => toggleStatus(u)} className="btn-ghost !py-1.5 !px-2.5 text-xs">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {tab === 'audit' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px]">
            <thead className="border-b border-line bg-canvas">
              <tr>
                <th className="table-th">Timestamp</th>
                <th className="table-th">Actor</th>
                <th className="table-th">Action</th>
                <th className="table-th">Entity</th>
                <th className="table-th">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {auditLogs.map((l) => (
                <tr key={l.id} className="hover:bg-canvas/60">
                  <td className="table-td text-xs text-muted whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                  <td className="table-td text-xs">
                    <p className="font-semibold text-ink">{l.actor_name || 'System'}</p>
                    <p className="capitalize text-muted">{l.user_role || 'system'}</p>
                  </td>
                  <td className="table-td font-mono text-[11px] font-bold text-brand-800">{l.action}</td>
                  <td className="table-td text-xs text-muted">{l.entity_type} #{l.entity_id || '—'}</td>
                  <td className="table-td text-xs text-ink">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Provision Staff / Admin Account">
        <form onSubmit={handleProvision} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label-text">Full Name</label><input required className="input-field" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} /></div>
            <div><label className="label-text">Role</label>
              <select className="input-field" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
                <option value="staff">Coordinator / Staff</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
          </div>
          <div><label className="label-text">Email Address</label><input type="email" required className="input-field" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label-text">Phone</label><input className="input-field" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} /></div>
            <div><label className="label-text">Initial Password</label><input type="password" minLength={8} required className="input-field" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} /></div>
          </div>
          <button type="submit" className="btn-primary w-full">Create Authorized Account</button>
        </form>
      </Modal>
    </Layout>
  );
}
