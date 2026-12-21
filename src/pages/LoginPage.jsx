import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  HandHeart,
  HeartHandshake,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo.jsx';
import { roleHomePath, useAuth } from '../lib/auth.jsx';

const DEMO_ROLES = [
  {
    role: 'admin',
    title: 'NGO Admin',
    email: 'admin@sevabridge.org',
    pass: 'Admin@123',
    icon: ShieldCheck,
    desc: 'Full CRUD, ledger, expenses, backups',
  },
  {
    role: 'donor',
    title: 'Donor',
    email: 'donor@sevabridge.org',
    pass: 'Donor@123',
    icon: HandHeart,
    desc: 'Donate, 80G receipts & impact tracking',
  },
  {
    role: 'volunteer',
    title: 'Volunteer',
    email: 'volunteer@sevabridge.org',
    pass: 'Volunteer@123',
    icon: Users,
    desc: 'Drives, tasks, hours & certificates',
  },
  {
    role: 'staff',
    title: 'Coordinator / Staff',
    email: 'staff@sevabridge.org',
    pass: 'Staff@123',
    icon: HeartHandshake,
    desc: 'Field aid logs & event attendance',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const hint = location.state?.hint;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demo) => {
    setEmail(demo.email);
    setPassword(demo.pass);
    setError('');
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Narrative Panel */}
      <div className="hidden flex-col justify-between bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-10 text-white lg:col-span-5 lg:flex">
        <Link to="/">
          <BrandLogo light size="lg" />
        </Link>
        <div>
          <h1 className="font-display text-4xl font-semibold leading-tight">
            One platform. Four role-secured portals.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-brand-100">
            Role-Based Access Control (RBAC) strictly isolates donor payment records, beneficiary identities, volunteer tasks, and administrative financial ledgers at both API and database layers.
          </p>
          <div className="mt-8 space-y-3 text-sm">
            <div className="flex items-center gap-2.5 text-brand-100">
              <Lock className="h-4 w-4 text-warm-200" />
              bcrypt password hashing &amp; signed JWT sessions
            </div>
            <div className="flex items-center gap-2.5 text-brand-100">
              <ShieldCheck className="h-4 w-4 text-warm-200" />
              Immutable donation ledger protected by SQL triggers
            </div>
          </div>
        </div>
        <p className="text-xs text-brand-200">
          VTS NGO • Secure Role-Based Login (FR-1.1 / FR-1.2)
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col justify-center bg-canvas px-4 py-10 sm:px-8 lg:col-span-7 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 lg:hidden">
            <Link to="/">
              <BrandLogo />
            </Link>
          </div>

          <h2 className="font-display text-3xl font-semibold text-ink">Sign in to your portal</h2>
          <p className="mt-1.5 text-sm text-muted">
            You will be routed automatically to your authorized dashboard based on your role.
          </p>

          {hint && (
            <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-xs font-medium text-brand-900">
              {hint}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="card mt-6 space-y-4 p-6">
            <div>
              <label htmlFor="login-email" className="label-text">Email Address</label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                className="input-field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="label-text">Password</label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                className="input-field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? 'Verifying Credentials...' : 'Sign In Securely'}
            </button>

            <p className="text-center text-xs text-muted">
              New to VTS NGO?{' '}
              <Link to="/register" className="font-semibold text-brand-700 hover:underline">
                Create a Donor or Volunteer account
              </Link>
            </p>
          </form>

          {/* Convenient Demo Role Cards */}
          <div className="mt-6">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">
              Quick Demo Credentials (click to autofill)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {DEMO_ROLES.map((d) => {
                const Icon = d.icon;
                return (
                  <button
                    key={d.role}
                    type="button"
                    onClick={() => quickFill(d)}
                    className="rounded-xl border border-line bg-white p-3 text-left transition-all hover:border-brand-400 hover:bg-brand-50/40"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-brand-700" />
                      <span className="text-xs font-bold text-ink">{d.title}</span>
                    </div>
                    <p className="mt-1 truncate text-[11px] font-mono text-muted">{d.email}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{d.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-6 text-center text-xs">
            <Link to="/" className="font-semibold text-muted hover:text-brand-800">
              ← Return to Public Campaign Portal
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
