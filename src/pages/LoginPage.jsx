import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  HandHeart,
  HeartHandshake,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo.jsx';
import { roleHomePath, useAuth } from '../lib/auth.jsx';

const DEMO_ROLES = [
  {
    role: 'admin',
    title: 'NGO Admin',
    email: 'admin@sevabridge.org',
    phone: '+91 98220 11234',
    pass: 'Admin@123',
    icon: ShieldCheck,
    desc: 'Full CRUD, ledger, expenses, backups',
  },
  {
    role: 'donor',
    title: 'Donor',
    email: 'donor@sevabridge.org',
    phone: '+91 98111 44556',
    pass: 'Donor@123',
    icon: HandHeart,
    desc: 'Donate, 80G receipts & impact tracking',
  },
  {
    role: 'volunteer',
    title: 'Volunteer',
    email: 'volunteer@sevabridge.org',
    phone: '+91 99230 55441',
    pass: 'Volunteer@123',
    icon: Users,
    desc: 'Drives, tasks, hours & certificates',
  },
  {
    role: 'staff',
    title: 'Coordinator / Staff',
    email: 'staff@sevabridge.org',
    phone: '+91 98220 22345',
    pass: 'Staff@123',
    icon: HeartHandshake,
    desc: 'Field aid logs & event attendance',
  },
];

export default function LoginPage() {
  const { login, sendOtp, loginWithOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState('otp'); // 'otp' | 'password'
  // Password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // OTP state
  const [identifier, setIdentifier] = useState('');
  const [otpSent, setOtpSent] = useState(null); // response from /otp/send
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const hint = location.state?.hint;

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handlePasswordSubmit = async (e) => {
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

  const handleSendOtp = async (e) => {
    e?.preventDefault();
    setError('');
    if (!identifier.trim()) {
      setError('Enter your registered email address or mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await sendOtp(identifier.trim(), 'login');
      setOtpSent(res);
      setOtpCode('');
      setCooldown(res.cooldownSeconds || 30);
    } catch (err) {
      setError(err.message);
      if (err.data?.retryAfter) setCooldown(err.data.retryAfter);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await loginWithOtp(identifier.trim(), otpCode.trim());
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demo) => {
    setError('');
    setEmail(demo.email);
    setPassword(demo.pass);
    setIdentifier(demo.email);
    setOtpSent(null);
    setOtpCode('');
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
            Sign in with a one-time OTP sent to your email or mobile number, or use your password. Role-Based Access Control (RBAC) protects donor records, beneficiary data, and financial ledgers.
          </p>
          <div className="mt-8 space-y-3 text-sm">
            <div className="flex items-center gap-2.5 text-brand-100">
              <Smartphone className="h-4 w-4 text-warm-200" />
              Email &amp; Mobile OTP login with 5-minute expiry
            </div>
            <div className="flex items-center gap-2.5 text-brand-100">
              <Lock className="h-4 w-4 text-warm-200" />
              bcrypt hashed credentials &amp; signed JWT sessions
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
            Log in with an OTP on your mobile number or email, or switch to password login.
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

          <div className="card mt-6 p-6">
            {/* Mode Switch */}
            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-canvas p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('otp');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                  mode === 'otp' ? 'bg-white text-brand-900 shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" /> OTP (Email / Mobile)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('password');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                  mode === 'password' ? 'bg-white text-brand-900 shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                <Lock className="h-3.5 w-3.5" /> Password
              </button>
            </div>

            {mode === 'otp' ? (
              !otpSent ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div>
                    <label htmlFor="login-identifier" className="label-text">
                      Email Address or Mobile Number
                    </label>
                    <div className="relative">
                      {identifier.includes('@') || !identifier ? (
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      ) : (
                        <Smartphone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      )}
                      <input
                        id="login-identifier"
                        type="text"
                        required
                        autoComplete="username"
                        className="input-field pl-10"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="you@example.com or 98111 44556"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted">
                      We&apos;ll send a 6-digit one-time passcode valid for 5 minutes.
                    </p>
                  </div>
                  <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
                    {submitting ? 'Sending OTP...' : 'Send OTP'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-900">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      OTP sent to {otpSent.maskedTarget} ({otpSent.channel === 'email' ? 'Email' : 'Mobile SMS'})
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(null);
                        setOtpCode('');
                        setError('');
                      }}
                      className="mt-1 text-[11px] font-semibold text-brand-700 hover:underline"
                    >
                      Change email or mobile number
                    </button>
                  </div>

                  {otpSent.demoOtp && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                      <p className="font-semibold">
                        Demo Preview Mode (no SMTP / SMS key configured)
                      </p>
                      <p className="mt-1">
                        Your verification OTP is:{' '}
                        <button
                          type="button"
                          onClick={() => setOtpCode(otpSent.demoOtp)}
                          className="rounded bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-widest text-brand-900 ring-1 ring-amber-300 hover:bg-amber-100"
                          title="Click to autofill OTP"
                        >
                          {otpSent.demoOtp}
                        </button>
                        <span className="ml-1.5 text-[10px] text-amber-800">(click to fill)</span>
                      </p>
                    </div>
                  )}

                  <div>
                    <label htmlFor="login-otp" className="label-text">Enter 6-Digit OTP</label>
                    <input
                      id="login-otp"
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      autoFocus
                      className="input-field text-center font-mono text-xl font-bold tracking-[0.4em]"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || otpCode.length !== 6}
                    className="btn-primary w-full py-3"
                  >
                    {submitting ? 'Verifying OTP...' : 'Verify OTP & Sign In'}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      disabled={cooldown > 0 || submitting}
                      onClick={handleSendOtp}
                      className="text-xs font-semibold text-brand-700 hover:underline disabled:cursor-not-allowed disabled:text-muted"
                    >
                      {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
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
              </form>
            )}

            <p className="mt-4 text-center text-xs text-muted">
              New to VTS NGO?{' '}
              <Link to="/register" className="font-semibold text-brand-700 hover:underline">
                Create a Donor or Volunteer account
              </Link>
            </p>
          </div>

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
                    <p className="truncate text-[10px] font-mono text-muted">{d.phone}</p>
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
