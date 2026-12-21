import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { HandHeart, Users } from 'lucide-react';
import BrandLogo from '../components/BrandLogo.jsx';
import { roleHomePath, useAuth } from '../lib/auth.jsx';

export default function RegisterPage() {
  const [params] = useSearchParams();
  const initialRole = params.get('role') === 'volunteer' ? 'volunteer' : 'donor';
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState(initialRole);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    skills: '',
    availability: '',
    interests: '',
    bio: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register({ ...form, role });
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/">
            <BrandLogo />
          </Link>
          <Link to="/login" className="text-sm font-semibold text-brand-700 hover:underline">
            Already registered? Sign In
          </Link>
        </div>

        <div className="card p-6 sm:p-8">
          <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
            Join VTS NGO
          </h1>
          <p className="mt-1 text-sm text-muted">
            Select your account type. Admin and Staff accounts are provisioned internally for security.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setRole('donor')}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                role === 'donor'
                  ? 'border-brand-700 bg-brand-50 ring-1 ring-brand-700'
                  : 'border-line bg-white hover:border-brand-300'
              }`}
            >
              <HandHeart className={`h-5 w-5 ${role === 'donor' ? 'text-brand-700' : 'text-muted'}`} />
              <span className="mt-2 text-sm font-bold text-ink">Donor</span>
              <span className="text-xs text-muted">Contribute &amp; get 80G receipts</span>
            </button>

            <button
              type="button"
              onClick={() => setRole('volunteer')}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                role === 'volunteer'
                  ? 'border-brand-700 bg-brand-50 ring-1 ring-brand-700'
                  : 'border-line bg-white hover:border-brand-300'
              }`}
            >
              <Users className={`h-5 w-5 ${role === 'volunteer' ? 'text-brand-700' : 'text-muted'}`} />
              <span className="mt-2 text-sm font-bold text-ink">Volunteer</span>
              <span className="text-xs text-muted">Join drives &amp; earn certificates</span>
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Full Name</label>
                <input required className="input-field" value={form.name} onChange={set('name')} placeholder="Aarav Mehta" />
              </div>
              <div>
                <label className="label-text">Phone Number</label>
                <input className="input-field" value={form.phone} onChange={set('phone')} placeholder="+91 98XXX XXXXX" />
              </div>
            </div>

            <div>
              <label className="label-text">Email Address</label>
              <input type="email" required className="input-field" value={form.email} onChange={set('email')} placeholder="you@example.com" />
            </div>

            <div>
              <label className="label-text">Password (min 8 chars, letters + numbers)</label>
              <input type="password" required minLength={8} className="input-field" value={form.password} onChange={set('password')} placeholder="Create a strong password" />
            </div>

            {role === 'volunteer' && (
              <div className="space-y-4 rounded-2xl border border-brand-100 bg-brand-50/40 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-800">
                  Volunteer Application Details (FR-4.1)
                </p>
                <div>
                  <label className="label-text">Skills</label>
                  <input required className="input-field" value={form.skills} onChange={set('skills')} placeholder="e.g., First Aid, Teaching, Logistics, Photography" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label-text">Availability</label>
                    <input required className="input-field" value={form.availability} onChange={set('availability')} placeholder="e.g., Weekends" />
                  </div>
                  <div>
                    <label className="label-text">Areas of Interest</label>
                    <input required className="input-field" value={form.interests} onChange={set('interests')} placeholder="Education, Healthcare, Relief" />
                  </div>
                </div>
                <div>
                  <label className="label-text">Short Bio / Motivation</label>
                  <textarea rows={2} className="input-field" value={form.bio} onChange={set('bio')} placeholder="Why would you like to volunteer with us?" />
                </div>
              </div>
            )}

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting
                ? 'Creating Account...'
                : role === 'volunteer'
                ? 'Submit Volunteer Application'
                : 'Create Donor Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
